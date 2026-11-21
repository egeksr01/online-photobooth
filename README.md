# 📸 SnapTogether — Online Photobooth & Çift Kişilik Foto Kabini

Modern, estetik ve Vercel üzerinde tek tıkla yayınlanmaya hazır online photobooth web uygulaması.

---

## ✨ Özellikler

### 1. 📷 Kamera & Çoklu Çekim
- **Kamera Erişimi**: Ön ve arka kamera desteği, anında ayna (mirror) efekti ile selfie görünümü.
- **Art Arda 4 Kare Çekim**: Tek tıkla 4 pozluk otomatik çekim serisi.
- **Geri Sayım & Ses Efektleri**: Her kare öncesi 3-2-1 sesli ve görsel geri sayım ile gerçek deklanşör (shutter) sesi.
- **Pozlar Arası Mola**: Pozlar arasında hazırlanmak için otomatik 2.5 saniyelik mola.

### 2. ⚡ Karanlık Ortamlar İçin Ekran Flaşı (Flash)
- Karanlık veya loş ortamlarda çekim yaparken yüzü aydınlatmak için ekran anlık olarak **bembeyaz** olur.
- Flaş ışığının tepe noktasında fotoğraf yakalanır ve yumuşak bir şekilde söner.
- Flaş istendiğinde tek tuşla açılıp kapatılabilir.

### 3. 👥 Solo & 2 Kişilik Online Kabin (Duo Mode)
- **Solo Mod**: Tek başına photobooth çekimi.
- **2 Kişilik Online Mod**:
  - Uzaktaki arkadaşın veya sevgilinle aynı odaya bağlanma (`?room=booth-xyz` bağlantısı veya oda kodu ile).
  - **WebRTC & PeerJS** ile sıfır gecikmeli canlı görüntü ve sesli sohbet.
  - İki kişi **aynı kareye yan yana (split composite)** yerleştirilir; sanki aynı kabindeymiş gibi fotoğrafta yan yana çıkarsınız!
  - **Senkronize Çekim**: Bir kişi çekimi başlattığında geri sayım, flaş ve çekim iki ekranda da aynı anda gerçekleşir.
  - Çekilen 4 fotoğraf anında her iki katılımcıya da iletilir.

### 4. 🎞️ Film Şeridi Özelleştirme & Layout Seçenekleri
- **Düzen (Layout)**:
  - **Alt alta 4'lü Şerit** (Klasik Life4Cuts / Kore tarzı 1x4 dikey photostrip).
  - **Kare 2x2 Grid** (Instagram ve sosyal medya için kare photobooth kartı).
- **Çerçeve Renkleri**:
  - **Siyah** (Klasik Noir stüdyo çerçevesi)
  - **Beyaz** (Minimalist stüdyo çerçevesi)
  - **Krem / Vintage Bej**
  - **Pastel Pembe**
  - **Gece Mavisi (Navy)**
- **Filtreler**: Doğal, Siyah & Beyaz, Vintage Film, Sıcak Işık, Soğuk Ton, Yumuşak Işık.
- **Yazı & Tarih Damgası**: Özel başlık, alt not, tarih ve saat damgası.
- **Sevimli Çıkartmalar (Stickers)**: Emojileri ve çıkartmaları film şeridine ekleyip süsleyebilme.

### 5. 💾 Yüksek Çözünürlüklü İndirme & Paylaşım
- HTML5 Canvas motoru ile baskı kalitesinde (1200x3800px veya 2000x2200px) ultra keskin PNG çıktısı.
- Tek tıkla dosyayı indirme veya panoya kopyalama imkanı.

---

## 🚀 Kurulum ve Yerel Çalıştırma

```bash
# Proje dizinine girin
cd online-photobooth

# Bağımlılıkları yükleyin
npm install

# Geliştirme sunucusunu başlatın
npm run dev
```

Tarayıcınızda `http://localhost:5173` adresini açarak hemen kullanabilirsiniz.

---

## 🌐 Vercel'e Dağıtım (Deployment)

Proje, Vercel için tamamen optimize edilmiş bir `vercel.json` dosyasına sahiptir.

### Yöntem 1: GitHub ile (Önerilen)
1. Bu projeyi bir GitHub deposuna yükleyin:
   ```bash
   git add .
   git commit -m "feat: initial online photobooth"
   git remote add origin https://github.com/KULLANICI_ADINIZ/online-photobooth.git
   git push -u origin master
   ```
2. [vercel.com](https://vercel.com) adresine gidin.
3. **"Add New..." -> "Project"** seçin ve GitHub deponuzu içe aktarın (Import).
4. Framework Preset olarak **Vite** otomatik algılanacaktır.
5. **Deploy** butonuna tıklayın. Siteniz 1 dakika içinde canlıya geçer!

### Yöntem 2: Vercel CLI ile
```bash
npm i -g vercel
vercel
```
Komutu çalıştırıp onaylayarak doğrudan terminalden de canlıya alabilirsiniz.
