
from getpass import getpass
from pwdlib import PasswordHash
from sqlalchemy import text
from database import engine

password_hash = PasswordHash.recommended()

with engine.begin() as connection:

    kullanicilar = connection.execute(text("""
        SELECT kullanici_id, ad_soyad, eposta
        FROM dbo.Kullanici
        WHERE aktif = 1
          AND sifre_hash IS NULL
    """)).mappings().all()

    for kullanici in kullanicilar:

        print("\nKullanıcı:", kullanici["ad_soyad"])
        print("E-posta:", kullanici["eposta"])

        while True:
            sifre = getpass("Şifre belirle: ")
            tekrar = getpass("Şifreyi tekrar gir: ")

            if len(sifre) < 12:
                print("Şifre en az 12 karakter olmalıdır.")
            elif sifre != tekrar:
                print("Şifreler eşleşmiyor.")
            else:
                break

        connection.execute(
            text("""
                UPDATE dbo.Kullanici
                SET sifre_hash = :sifre
                WHERE kullanici_id = :id
            """),
            {
                "sifre": password_hash.hash(sifre),
                "id": kullanici["kullanici_id"]
            }
        )

        print("Şifre hazırlandı.")

print("\nİşlem tamamlandı.")
