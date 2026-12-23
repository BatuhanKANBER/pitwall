<h1 align="center">🏁 Pit Wall</h1>

<p align="center">
  Claude Code terminallerini F1 araçları gibi yöneten macOS uygulaması.<br>
  Hangisi çalışıyor, hangisi seni bekliyor, tek bakışta gör.
</p>

<p align="center">
  <a href="https://github.com/BatuhanKANBER/pitwall/releases/latest/download/Pit-Wall-mac-arm64.dmg"><b>⬇️ Pit Wall'u indir (macOS, Apple Silicon)</b></a><br>
  <sub>86 MB · <a href="https://github.com/BatuhanKANBER/pitwall/releases">Tüm sürümler</a></sub>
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

1. [Uygulamayı indir](https://github.com/BatuhanKANBER/pitwall/releases/latest/download/Pit-Wall-mac-arm64.dmg) ve DMG dosyasını aç.
2. **Pit Wall**'u yanındaki **Applications** (Uygulamalar) klasörüne sürükle.
3. Uygulamayı aç. macOS ilk açılışta engeller, çünkü uygulama Apple tarafından onaylanmış (notarize) değil. **Sistem Ayarları → Gizlilik ve Güvenlik** bölümüne gidip **Yine de Aç**'a bas. Bunu bir kez yapman yeterli.

## İlk turun

1. **⌘N** ile yeni bir araç oluştur: klasörünü, adını ve rengini seç.
2. Claude'a bir iş ver. Araç piste çıkar.
3. İş bitince ya da Claude senden izin isteyince araç pite girer. **⌘J** ile sıradaki araca geç.

![Yeni araç penceresi](docs/yeni-arac.png)

Bir araca tıklayınca terminali pistin altında açılır. Aradaki çizgiyi sürükleyerek boyutunu değiştirebilir, **⌘D** ile en fazla üç terminali yan yana açabilirsin.

![Pistin altında açık terminal](docs/terminal.png)

## Terminal renkleri

**⌘,** ile ya da üst çubuktaki damla simgesiyle renk penceresini aç. Hazır temalardan birini (Pit Wall, Siyah, Dracula, Nord, Solarized, Açık) seç, istersen arka plan, yazı ve imleç rengini kendin belirle. Değişiklik açık terminallerde anında görünür, seçimin bütün terminallere uygulanır ve saklanır.

<img src="docs/renkler.png" width="480" alt="Terminal renkleri penceresi: altı hazır tema, özel renkler ve önizleme">

## Canlı istatistikler

Sağ alttaki panel kendiliğinden güncellenir:

- **Limitler:** Claude aboneliğinin 5 saatlik ve haftalık limitinin ne kadarı doldu, ne zaman sıfırlanacak.
- **Seçili terminal:** Çalışma ve bekleme süresi, verilen iş, araç çağrısı, token ve bağlam doluluğu. Açık terminal yoksa hepsinin toplamı görünür.
- **Claude kullanımı:** Bugünün ya da son 7 günün token'ları, günlere ve modellere göre.

Veriler bilgisayarındaki Claude Code kayıtlarından okunur, hiçbir yere gönderilmez. Limitler yalnızca abonelikte ve ilk yanıttan sonra görünür. Paneli **⌘I** ile gizleyebilirsin.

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
| ⌘, | Terminal renkleri |
| ⇧Enter | Claude'da yeni satır |
| ⌘I | İstatistikleri göster/gizle |
| ⇧⌘M | Sesi aç/kapat |

## Sık sorulanlar

**Pencereyi kapatınca terminaller durur mu?**
Hayır. Kırmızı düğme yalnızca pencereyi gizler. Terminaller, uygulamadan **⌘Q** ile çıkınca durur.

**Uygulamayı yeniden açınca ne olur?**
Araçların klasör, ad ve renkleriyle geri gelir. Önceki Claude konuşmasını sürdürmek için garajdaki aracın üzerine gelip **Devam et**'e bas. Diğer komutları yeniden başlatman gerekir.

**Claude ayarlarım değişir mi?**
Hayır. `~/.claude/settings.json` dosyana dokunulmaz. Kendi durum satırın varsa o da çalışmaya devam eder.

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
npm run package    # release/ içine uygulama ve DMG
```

### Kod yapısı

- `src/shell`: Terminaldeki `claude` komutunu, durum hook'larını içeren ek bir `--settings` dosyasıyla başlatır. zsh ve bash desteklenir.
- `src/main/hooks.js`: Hook'ları yalnızca kullanıcının erişebildiği yerel bir Unix soketinden dinler.
- `src/shared/state.js`: Garaj, pist ve pit arasındaki geçiş kuralları. Esc ile kesme hook üretmediği için pencere başlığı da izlenir.
- `src/main/usage.js`: Token kullanımını yerel konuşma kayıtlarından ayrı bir iş parçacığında toplar.
- `src/shell/statusline.sh`: Limitleri Claude'un durum satırı verisinden alır.
- `src/renderer/scene.js`: Araçların hareketi. `track.js` pisti, `car.js` aracı ve ekibi çizer.

</details>
