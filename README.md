# 7/24 Ses Botu

Discord botu bir ses kanalina girer ve orada kalir. Baglanti koparsa geri girer. Bot Render uzerinde calisir. Bilgisayarin kapali olsa da seste kalir.

## Gerekli bilgiler

- `DISCORD_TOKEN`: bot token (Discord Developer Portal > Bot)
- `GUILD_ID`: sunucu kimligi (Discord ayarlarinda gelistirici modu acikken sag tik > Kimligi kopyala)
- `VOICE_CHANNEL_ID`: ses kanalinin kimligi (ayni yontem)

Botu sunucuya eklerken `Connect` iznini ver. Ses kanalinin izinlerinde botun baglanmasina izin ver.

## Yerelde deneme

1. `.env.example` dosyasini `.env` olarak kopyala ve degerleri doldur.
2. `npm install`
3. `npm start`

Bot `ok` adresini `http://127.0.0.1:3000/` uzerinde acar.

Yerel calisma bilgisayar acikken surer. Bilgisayari kapatinca bot durur. Bunun icin Render kullan.

## GitHub ve Render

1. Bu klasoru bir GitHub deposuna yukle.
2. Render > New > Blueprint sec ve depoyu bagla. `render.yaml` okunur.
3. `DISCORD_TOKEN`, `GUILD_ID`, `VOICE_CHANNEL_ID` degerlerini gir. Bunlari git'e koyma.
4. Deploy bitince servis acilir ve bot sese girer.

## Uyumayi engelleme (kodda hazir)

Bot, Render'in verdigi `RENDER_EXTERNAL_URL` adresine 10 dakikada bir istek atar. Bu istek servisi uyanik tutar. Ek ayar gerekmez.

- Adresi elle vermek istersen `KEEPALIVE_URL` degiskenini kullan.
- Sadece kontrol icin: `KEEPALIVE_MS=300000` gibi bir deger araligi degistirir (varsayilan 600000 = 10 dakika).
- Render ucretsiz plan ayda 750 saat verir. Tek servis 24/7 calisirsa bu siniri neredeyse doldurur. Ikinci bir ucretsiz servis ayni anda calisirsa ikisi de askiya alinir.
- Ucretsiz planda Render ara sira servisi yeniden baslatir. Bot kendisi geri girer, birkac saniye surer.
- Kesin 7/24 icin Starter plan gerekir. Orada uyku yok.

## 7/24 kalma

- Ucretsiz planda servis 15 dakika istek almazsa uyur. Uyumamasi icin bir izleyici kullan: UptimeRobot veya cron-job.org ile servis adresine 10-14 dakikada bir istek at.
- Ucretsiz planda Render ara sira servisi yeniden baslatir. Bot kendisi geri girer ama bu birkac saniye surer.
- Kesin 7/24 icin Render'da Starter plana gec. Uyku olmaz.

## Notlar

- Bot sessiz ses akisi calar. Bu, ses baglantisinin kararli kalmasi icindir.
- Ses motoru icin `opusscript`, sifreleme icin `libsodium-wrappers`, sessiz akis icin `ffmpeg-static` kullanilir.
- Discord artik seste DAVE sifrelemesi istiyor. Bu yuzden `@discordjs/voice` 0.19 veya uzeri ve `@snazzah/davey` gerekli. Bunlar olmadan baglanti `Hello` sonrasi kapanir.
- `PORT` degiskeni Render tarafindan atanir. Elle verme.
