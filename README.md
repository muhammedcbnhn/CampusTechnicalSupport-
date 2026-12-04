
# Kampüs Teknik Destek, Ağ Envanteri ve Arıza Yönetim Sistemi

## Kullanılan Teknolojiler

- Python 3.13
- FastAPI
- Microsoft SQL Server 2025 Express
- SQL Server Management Studio
- SQLAlchemy
- PyODBC
- HTML5
- CSS3
- JavaScript
- Jinja2
- Chart.js
- Argon2

## Sistem Gereksinimleri

- Python 3.13
- Microsoft SQL Server
- SQL Server Management Studio
- ODBC Driver 18 for SQL Server
- İnternet bağlantısı (Chart.js grafikleri için)

## 1. Veritabanı Kurulumu

SQL Server Management Studio üzerinden
KampusTeknikDestek_FINAL.bak dosyasını geri yükleyiniz.

Veritabanı adı KampusTeknikDestek olmalıdır.

database.py dosyasındaki SQL Server sunucu adını
kendi bilgisayarınıza göre düzenleyiniz.

Varsayılan sunucu: .\SQLEXPRESS

## 2. Python Sanal Ortamının Oluşturulması

Proje klasöründe terminal açarak çalıştırınız:

    python -m venv venv

    venv\Scripts\activate

## 3. Gerekli Kütüphanelerin Kurulması

    python -m pip install -r requirements.txt

## 4. Oturum Anahtarının Oluşturulması

Terminalde aşağıdaki komutu çalıştırınız:

    python -c "import secrets; print(secrets.token_hex(32))"

.env.example dosyasının bir kopyasını oluşturunuz.

Dosyanın adını .env olarak değiştiriniz.

SESSION_SECRET alanına oluşturulan anahtarı yazınız.

## 5. Uygulamanın Başlatılması

    python -m uvicorn main:app --reload

Tarayıcı üzerinden aşağıdaki adrese giriniz:

http://127.0.0.1:8000

## Sistem Modülleri

1. Giriş ve Yetkilendirme
2. Genel Bakış
3. Arıza Yönetimi
4. Cihaz Envanteri
5. Ağ Yönetimi
6. Bakım Kayıtları
7. Kullanıcı Yönetimi
8. Raporlar ve Analizler

## Veritabanı Yapısı

- 14 tablo
- 11 View
- 3 Stored Procedure
- 1 Trigger
- 32 Index

## Güvenlik Özellikleri

- Argon2 şifre hashleme
- Rol bazlı erişim kontrolü
- CSRF koruması
- Parametreli SQL sorguları
- Oturum sürümü kontrolü
- Şifre değişiminde eski oturumların geçersiz kılınması
- Aktif ve pasif kullanıcı yönetimi

## Kullanıcı Rolleri

- Yönetici
- Teknik Destek
- Personel

## Açıklama

Bu proje, üniversite kampüslerinde teknik destek
işlemlerinin, cihaz envanterinin, ağ bilgilerinin,
arıza taleplerinin ve bakım kayıtlarının merkezi
olarak yönetilmesi amacıyla geliştirilmiştir.

Uygulama yerel geliştirme ve akademik gösterim
amacıyla hazırlanmıştır.
