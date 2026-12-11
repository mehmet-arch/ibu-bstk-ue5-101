# İstanbul Beykent Üniversitesi — Bilişim Sistemleri ve Teknolojileri Kulübü
## Unreal Engine 5 — 101 | Canlı Eğitim Portalı

- **Canlı Site (GitHub Pages):** https://mehmet-arch.github.io/ibu-bstk-ue5-101/
- **Tarihler (18:00 – 20:00 · TRT / UTC+3):** 11, 14, 16, 18, 21 ve 23 Aralık 2026 (6 Oturum × 2 Saat = 12 Saat)
- **Eğitmenler:** Tuncay Sevindik (Bölüm Başkanı & Eğitmen) & Mehmet Çağlar (Öğrenci Eğitmen · BSTK)
- **Canlı Yayın:** Zoom (40 Dakika 3 Parçalı Hızlı Link Geçiş Sistemi)

---

## 1. `git pull` / `push` Olmadan Tek Tıkla Canlı Yayınlama (Önerilen)

Ders kayıtlarını, Zoom linklerini, ders notlarını, duyuruları ve assetleri **bilgisayarınıza repo çekmeden (`git pull` / `commit` / `push` yapmadan)** doğrudan canlı site üzerinden güncelleyebilirsiniz.

### Tek Seferlik Token Kurulumu (2 Dakika)
1. GitHub'da **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token** yolunu açın.
2. **Expiration (Süre):** 30 gün (veya eğitim süresi kadar) seçin.
3. **Repository access:** **Only select repositories** → `mehmet-arch/ibu-bstk-ue5-101` seçin.
4. **Permissions → Repository permissions → Contents:** **Read and write** yetkisi verip token'ı oluşturun.
5. Canlı sitede sağ üstten **Eğitmen Girişi** → **Parola & Yayınla** sekmesine girin, token'ı yapıştırın ve **Token'ı Bu Tarayıcıya Kaydet** butonuna basın.

> **Güvenlik Notu:** Token yalnızca kendi tarayıcınızın `localStorage` alanında tutulur; `course-data.json` dosyasına veya GitHub reposuna asla yazılmaz. Ortak veya okul bilgisayarlarında token kaydetmeyin; işiniz bittiğinde **Kilitle / Çıkış** yapın.

### Günlük Güncelleme Akışı (Her Sekmeden Tek Tık)
1. Canlı sitede **Eğitmen Girişi** ile paneli açın.
2. **Hızlı Zoom (40 Dk)**, **Ders Başlıkları, Konular & Notlar** veya **Asset & Uygulama** sekmesinde istediğiniz değişiklikleri yapın.
3. Panelin alt çubuğunda her sekmeden erişilebilen **GitHub'a Canlı Yayınla** butonuna basın:
   - Aktif formdaki kaydedilmemiş alanlar yayınlama öncesinde otomatik olarak kaydedilir.
   - Uzak `course-data.json` başka bir cihazdan güncellenmişse üzerine yazmadan önce **SHA çakışma uyarısı** gösterilir.
   - Alt çubuktaki taslak rozeti (`Yayınlanmamış Taslak` / `Canlı ile Senkron`) yerel taslak durumunu anlık gösterir.
4. GitHub Pages değişiklikleri ~30–60 saniye içinde canlıya alır. Öğrencilerin açık **Canlı Ders** ve **Tekrarlar & Notlar** ekranları 20 saniyelik otomatik senkronizasyonla (sayfa yenilemeye gerek kalmadan) güncel veriyi otomatik çeker.

### Yedek Yayınlama Yöntemleri
- **JSON İndir / Manuel Düzenle:** Token kullanmak istemezseniz panel altından **course-data.json İndir** ile dosyayı indirip repoya yükleyebilir veya doğrudan [GitHub web arayüzünden `course-data.json`](https://github.com/mehmet-arch/ibu-bstk-ue5-101/edit/main/course-data.json) dosyasını düzenleyip **Commit changes** yapabilirsiniz.
- **GitHub Gist ile Anlık Zoom Linki (`remoteLiveJsonUrl`):** Canlı ders ortasında Pages beklemeden Zoom linki değiştirmek için bir GitHub Gist'e `liveConfig` JSON'unu yapıştırıp Gist'in `Raw` adresini **Hızlı Zoom** sekmesindeki `Uzak Canlı Zoom JSON URL` alanına girebilirsiniz.

---

## 2. Otomatik Ders Takvimi (TRT `UTC+3`) ve +60 Dakika Uzatma Kuralı

- **Sabit Türkiye Saati (`+03:00`):** Tüm ders başlangıç/bitiş saatleri ve geri sayım sayacı, öğrencinin cihaz/tarayıcı saat diliminden bağımsız olarak **TRT (`UTC+3`)** üzerinden hesaplanır.
- **Otomatik Oturum Geçişi:** `Planlandı` (`scheduled`) modunda bir oturumun bitiş saati (`20:00`) geçtiğinde ana ekran ve geri sayım **otomatik olarak sıradaki oturuma** geçer; biten oturum kayıt eklenene kadar `Tamamlandı`, kayıt eklenince `Kayıt Yayında` rozetini gösterir.
- **+60 Dakika Canlı Uzatma Kuralı:** Ders `20:00`'yi aşarsa **Canlı Yayında (`live`)** modu aktif oturumu bitiş saatinden sonra **+60 dakikaya kadar (`21:00`)** ekranda sabit tutar. 60 dakika dolduğunda eğitmen modu geri almayı unutsa bile portal otomatik olarak sıradaki oturuma geçer ve görüntülenen Zoom parçasını `1. Parça`'ya sıfırlar.
- **Eğitim Sonu:** Son oturum (`23 Aralık 2026 · 20:00`) tamamlandığında geri sayım sıfırda takılı kalmak yerine `Eğitim Tamamlandı` durumuna geçer.

---

## 3. Ders Tekrarı (Video Kaydı) Nasıl Eklenir?

### Önerilen Platform ve Link Kuralları
- **En Güvenli Seçenek — YouTube (Liste Dışı / Unlisted):** Yüklerken **Yerleştirmeye izin ver (Allow embedding)** ayarının açık olduğundan emin olun.
  - Desteklenen biçimler: `https://youtu.be/VIDEO_ID`, `https://www.youtube.com/watch?v=VIDEO_ID` (`?si=...&v=...` dahil), `/live/`, `/shorts/`, `studio.youtube.com/video/...` ve oynatma listeleri (`/playlist?list=...`).
- **Google Drive:** Paylaşım ayarını **"Bağlantıya sahip herkes → Görüntüleyen"** yapın (`/file/d/FILE_ID/view`, `?usp=sharing`, `open?id=...`, `uc?id=...` desteklenir).
- **Vimeo ve Doğrudan MP4/WebM:** Gizlilik hash'li Vimeo linkleri (`vimeo.com/ID/HASH`) ve sorgu parametreli `.mp4`/`.webm` bağlantıları desteklenir.
- **Zoom Bulut Kayıtları (`zoom.us/rec/...`):** Zoom güvenlik kısıtlamaları nedeniyle iframe içinde oynatılamaz; portal bu linkleri otomatik algılayıp kırık kutu yerine güvenli **"Videoyu Yeni Sekmede Aç ↗"** kartı gösterir. Tüm gömülü oynatıcıların altında da her zaman harici açma butonu bulunur.

### Tek Birleştirilmiş Video veya 3×40 Dk Parçalı Kayıt Ekleme
1. **Eğitmen Paneli → Ders Başlıkları, Konular & Notlar** sekmesini açıp ilgili oturumu seçin (ör. `Oturum 01`).
2. **İki seçenekten birini (veya her ikisini) doldurun:**
   - **Tek Video (Birleştirilmiş Kayıt):** Linki **Ders Tekrarı Video Linki** (`replayUrl`) alanına yapıştırın ve **Video Zaman Damgaları** bölümünü `MM:SS | Bölüm Başlığı` (veya `HH:MM:SS | Başlık`) biçiminde güncelleyin.
   - **3 Ayrı Zoom Parçası (Birleştirmeden):** **1. Parça**, **2. Parça** ve **3. Parça** video link alanlarını (`replayParts`) doldurun. Öğrenci ekranında oynatıcı üstünde otomatik parça geçiş sekmeleri açılır.
3. Ders notlarında `[Link Metni](https://...)` Markdown bağlantıları ve çıplak `https://...` adresleri otomatik olarak tıklanabilir hâle gelir.
4. Alt çubuktan **GitHub'a Canlı Yayınla** butonuna basın ve ~60 saniye sonra **Gizli Sekmede** `Tekrarlar & Notlar` ekranını doğrulayın.
