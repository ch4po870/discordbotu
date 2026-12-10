import 'dotenv/config';
import express from 'express';
import { spawn } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import { Client, GatewayIntentBits } from 'discord.js';
import {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  StreamType,
} from '@discordjs/voice';

// Kullanici ID yerine link yapistirirsa son sayi grubunu al.
function idOf(value) {
  const matches = String(value ?? '').match(/\d{15,25}/g);
  return matches ? matches[matches.length - 1] : String(value ?? '').trim();
}

const DISCORD_TOKEN = String(process.env.DISCORD_TOKEN ?? '').trim();
const GUILD_ID = idOf(process.env.GUILD_ID);
const VOICE_CHANNEL_ID = idOf(process.env.VOICE_CHANNEL_ID);
const PORT = Number(process.env.PORT) || 3000;

// Render web servisi bir port dinlemeli. Disaridan gelen istek servisi uyanik tutar.
const app = express();
app.get('/', (_req, res) => res.type('text/plain').send('ok'));
app.get('/health', (_req, res) => res.type('text/plain').send('ok'));
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[http] health server on port ${PORT}`);
});

// Render ucretsiz planda servis 15 dakika bos kalirsa uyur. Bot kendi adresine
// duzenli istek atar, boylece servis uyanik kalir. Render adresi kendisi verir.
const KEEPALIVE_URL = String(process.env.KEEPALIVE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');
const KEEPALIVE_MS = Number(process.env.KEEPALIVE_MS) || 10 * 60 * 1000;

async function keepAlive() {
  if (!KEEPALIVE_URL) return;
  const target = `${KEEPALIVE_URL}/health`;
  try {
    const res = await fetch(target, { signal: AbortSignal.timeout(30000) });
    console.log(`[keepalive] ${res.status} ${target}`);
  } catch (err) {
    console.error('[keepalive] istek basarisiz:', err.message);
  }
}

if (KEEPALIVE_URL) {
  console.log(`[keepalive] hedef: ${KEEPALIVE_URL} | aralik: ${Math.round(KEEPALIVE_MS / 1000)} sn`);
  setTimeout(keepAlive, 20000);
  setInterval(keepAlive, KEEPALIVE_MS);
} else {
  console.log('[keepalive] adres yok. Render bunu kendisi verir (RENDER_EXTERNAL_URL).');
}

if (!DISCORD_TOKEN || !GUILD_ID || !VOICE_CHANNEL_ID) {
  console.error('[env] DISCORD_TOKEN, GUILD_ID ve VOICE_CHANNEL_ID gerekli');
  process.exit(1);
}

console.log('[env] sunucu:', GUILD_ID, '| kanal:', VOICE_CHANNEL_ID);

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

const player = createAudioPlayer();
let connection = null;
let joining = false;
let reconnectTimer = null;
let lastReadyAt = 0;
let lastAttemptAt = 0;

// 15 saniyede bir kontrol. 30 saniye boyunca hazir degilse yeniden katil.
setInterval(() => {
  if (connection && connection.state.status === VoiceConnectionStatus.Ready) return;
  if (Date.now() - Math.max(lastAttemptAt, lastReadyAt) < 30000) return;
  console.warn('[voice] denetim: baglanti hazir degil, yeniden katiliniyor');
  try { connection?.destroy(); } catch {}
  connection = null;
  joining = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  joinVoice();
}, 15000);

// Sessiz ses akisi. Baglanti canli kalsin diye surekli calar.
function silentResource() {
  const ffmpeg = spawn(ffmpegPath, [
    '-re',
    '-f', 'lavfi',
    '-i', 'anullsrc=r=48000:cl=stereo',
    '-f', 's16le',
    '-ar', '48000',
    '-ac', '2',
    '-loglevel', 'error',
    'pipe:1',
  ]);
  ffmpeg.on('error', (err) => console.error('[ffmpeg]', err.message));
  return createAudioResource(ffmpeg.stdout, { inputType: StreamType.Raw });
}

player.on(AudioPlayerStatus.Idle, () => {
  player.play(silentResource());
});
player.on('error', (err) => {
  console.error('[player]', err.message);
  player.play(silentResource());
});

// Ayni anda tek bir yeniden baglanma denemesi olsun.
function scheduleJoin(delayMs = 5000) {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    joinVoice();
  }, delayMs);
}

async function joinVoice() {
  if (joining) return;
  joining = true;
  lastAttemptAt = Date.now();

  try {
    let guild = client.guilds.cache.get(GUILD_ID);
    if (!guild) {
      guild = await client.guilds.fetch(GUILD_ID).catch(() => null);
    }
    if (!guild) {
      console.warn('[voice] sunucu bulunamadi. GUILD_ID dogru mu? Bot sunucuda mi?');
      joining = false;
      return scheduleJoin(20000);
    }

    const channel = guild.channels.cache.get(VOICE_CHANNEL_ID);
    if (!channel) {
      console.warn('[voice] ses kanali bulunamadi. VOICE_CHANNEL_ID dogru mu?');
      joining = false;
      return scheduleJoin(20000);
    }

    if (connection) {
      connection.destroy();
      connection = null;
    }

    connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: guild.id,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: true,
      selfMute: false,
      debug: true,
    });

    connection.on('stateChange', (oldState, newState) => {
      console.log(`[voice] durum: ${oldState.status} -> ${newState.status}`);
    });

    connection.on(VoiceConnectionStatus.Ready, () => {
      console.log('[voice] kanala baglandi:', channel.name);
      joining = false;
      lastReadyAt = Date.now();
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    });

    connection.on(VoiceConnectionStatus.Disconnected, () => {
      console.warn('[voice] baglanti koptu, yeniden kurulacak');
      try { connection?.destroy(); } catch {}
      connection = null;
      joining = false;
      scheduleJoin(5000);
    });

    connection.on(VoiceConnectionStatus.Destroyed, () => {
      console.warn('[voice] baglanti kapandi, yeniden kurulacak');
      connection = null;
      joining = false;
      scheduleJoin(5000);
    });

    connection.subscribe(player);
    if (player.state.status !== AudioPlayerStatus.Playing) {
      player.play(silentResource());
    }
  } catch (err) {
    console.error('[voice] hata:', err.message);
    joining = false;
    scheduleJoin(10000);
  }
}

client.once('clientReady', () => {
  console.log(`[bot] giris yapildi: ${client.user.tag}`);
  joinVoice();
});

client.on('error', (err) => console.error('[bot]', err.message));

client.login(DISCORD_TOKEN).catch((err) => {
  console.error('[bot] giris basarisiz:', err.message);
  console.log('[bot] ipucu: token 72 karakter olmali ve gizli anahtar olmali');
  process.exit(1);
});

// Render servisi yeniden baslatirsa temiz kapanis.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log(`[app] ${signal} alindi, kapatiliyor`);
    try { connection?.destroy(); } catch {}
    client.destroy();
    process.exit(0);
  });
}
