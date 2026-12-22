<h1 align="center">🏁 Pit Wall</h1>

<p align="center">
  Claude Code terminallerini F1 araçları gibi yöneten macOS uygulaması.<br>
  Hangisi çalışıyor, hangisi seni bekliyor, tek bakışta gör.
</p>

<p align="center">
  <a href="https://github.com/BatuhanKANBER/pitwall/releases/download/v0.1.0/Pit-Wall-0.1.0-mac-arm64.zip"><b>⬇️ Pit Wall'u indir (macOS, Apple Silicon)</b></a><br>
  <sub>Sürüm 0.1.0 · 115 MB · <a href="https://github.com/BatuhanKANBER/pitwall/releases">Tüm sürümler</a></sub>
</p>

![Pit Wall: garaj, pist ve pit](docs/genel.png)

## Nasıl çalışır?

Her terminal bir araçtır ve durumuna göre kendiliğinden yer değiştirir.

| Yer | Anlamı |
| --- | --- |
| 🅿️ **Garaj** (sol) | Yeni açılan ya da boşta duran terminaller |
| 🏎️ **Pist** (orta) | Claude'un çalıştığı terminaller |
| 🔧 **Pit** (sağ) | Seni bekleyenler: izin isteği, biten iş, bildirim, hata |

Bir araç pite girince sesli uyarı alırsın. Uygulama arka plandaysa macOS bildirimi de gelir.

## Kurulum

**Gerekenler:** Apple Silicon (M serisi) Mac, macOS 13 veya üstü ve [Claude Code](https://claude.com/claude-code). Intel Mac'lerde çalışmaz.

1. [Uygulamayı indir](https://github.com/BatuhanKANBER/pitwall/releases/download/v0.1.0/Pit-Wall-0.1.0-mac-arm64.zip) ve zip dosyasını aç.
2. `Pit Wall.app` dosyasını **Uygulamalar** klasörüne taşı.
3. Uygulamayı aç. macOS ilk açılışta engeller, çünkü uygulama Apple tarafından onaylanmış (notarize) değil. **Sistem Ayarları → Gizlilik ve Güvenlik** bölümüne gidip **Yine de Aç**'a bas. Bunu bir kez yapman yeterli.

## İlk turun

1. **⌘N** ile yeni bir araç oluştur: klasörünü, adını ve rengini seç.
2. Claude'a bir iş ver. Araç piste çıkar.
3. İş bitince ya da Claude senden izin isteyince araç pite girer. **⌘J** ile sıradaki araca geç.

![Yeni araç penceresi](docs/yeni-arac.png)

Bir araca tıklayınca terminali pistin altında açılır. Aradaki çizgiyi sürükleyerek boyutunu değiştirebilir, **⌘D** ile en fazla üç terminali yan yana açabilirsin.

![Pistin altında açık terminal](docs/terminal.png)

## Kısayollar

| Kısayol | İşlev |
| --- | --- |
| ⌘T / ⌘N | Hızlı yeni terminal / ayarlı yeni araç |
| ⌘J | Pitte sıradaki araca geç |
| ⌘1–9, ⌥⌘← / → | Araç seç, önceki / sonraki |
| ⌘E / ⇧⌘E | Terminali göster-gizle / büyüt |
| ⌘D ya da ⌘ + tık | Yan yana aç (en fazla 3) |
| ⌘F, ⌘K, ⌘W | Bul, temizle, kapat |
| ⌘+ / ⌘- / ⌘0 | Yazıyı büyüt, küçült, sıfırla |
| ⇧Enter | Claude'da yeni satır |
| ⇧⌘M | Sesi aç/kapat |

## Sık sorulanlar

**Pencereyi kapatınca terminaller durur mu?**
Hayır. Kırmızı düğme yalnızca pencereyi gizler. Terminaller, uygulamadan **⌘Q** ile çıkınca durur.

**Uygulamayı yeniden açınca ne olur?**
Araçların klasör, ad ve renkleriyle geri gelir. Önceki Claude konuşmasını sürdürmek için garajdaki aracın üzerine gelip **Devam et**'e bas. Diğer komutları yeniden başlatman gerekir.

**Claude ayarlarım değişir mi?**
Hayır. `~/.claude/settings.json` dosyana dokunulmaz.

**Claude dışındaki programlarla çalışır mı?**
Evet, her terminal komutu çalışır. Zil (BEL), OSC 9 ya da OSC 777 ile bildirim gönderen programlar da aracı pite sokar.

<details>
<summary><b>Geliştiriciler için</b></summary>

### Kaynaktan çalıştırma

```sh
git clone https://github.com/BatuhanKANBER/pitwall.git
cd pitwall
npm install
npm start          # geliştirme
npm test           # durum makinesi testleri
npm run package    # release/Pit Wall.app
```

### Kod yapısı

- `src/shell`: Terminaldeki `claude` komutunu, durum hook'larını içeren ek bir `--settings` dosyasıyla başlatır. zsh ve bash desteklenir.
- `src/main/hooks.js`: Hook'ları yalnızca kullanıcının erişebildiği yerel bir Unix soketinden dinler.
- `src/shared/state.js`: Garaj, pist ve pit arasındaki geçiş kuralları. Esc ile kesme hook üretmediği için pencere başlığı da izlenir.
- `src/renderer/scene.js`: Araçların hareketi. `track.js` pisti, `car.js` aracı ve ekibi çizer.

</details>
