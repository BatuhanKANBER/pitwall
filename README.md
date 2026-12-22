# Pit Wall

Terminalleri F1 araçları gibi yöneten macOS uygulaması. Her terminal bir araçtır.

| Yer | Anlamı |
| --- | --- |
| Garaj (sol) | Yeni açılan ya da boşta duran terminaller |
| Pist (orta) | Claude'un çalıştığı terminaller |
| Pit (sağ) | Seni bekleyenler: izin isteği, biten iş, bildirim, hata |

## Çalıştırma

```sh
npm install
npm start          # geliştirme
npm test           # durum makinesi testleri
npm run package    # release/Pit Wall.app
```

## Kısayollar

| Kısayol | İşlev |
| --- | --- |
| ⌘T / ⌘N | Hızlı yeni terminal / ayarlı yeni araç |
| ⌘J | Pitte sıradaki araca geç |
| ⌘1–9, ⌥⌘← / → | Araç seç, önceki / sonraki |
| ⌘E / ⇧⌘E | Terminali göster-gizle / büyüt |
| ⌘D ya da ⌘ + tık | Yan yana aç (en fazla 3) |
| ⌘F, ⌘K, ⌘W | Bul, temizle, kapat |
| ⇧Enter | Claude'da yeni satır |
| ⇧⌘M | Sesi aç/kapat |

## Nasıl çalışır

- `src/shell`: Terminaldeki `claude` komutunu, durum hook'larını içeren ek bir `--settings` dosyasıyla başlatır. `~/.claude/settings.json` değişmez. zsh ve bash desteklenir.
- `src/main/hooks.js`: Hook'ları yalnızca kullanıcının erişebildiği yerel bir Unix soketinden dinler.
- `src/shared/state.js`: Garaj, pist ve pit arasındaki geçiş kuralları. Esc ile kesme hook üretmediği için pencere başlığı da izlenir.
- `src/renderer/scene.js`: Araçların hareketi. `track.js` pisti, `car.js` aracı ve ekibi çizer.
- Diğer programlar zil (BEL), OSC 9 ya da OSC 777 ile bildirim gönderince de araç pite girer.
