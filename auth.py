
from sqlalchemy import text
from pwdlib import PasswordHash
from database import engine

password_hash = PasswordHash.recommended()


def kullanici_dogrula(eposta, sifre):

    with engine.connect() as connection:

        kullanici = connection.execute(
            text("""
                
SELECT
    kullanici_id,
    ad_soyad,
    eposta,
    aktif,
    sifre_hash,
    oturum_surumu
FROM dbo.Kullanici

                WHERE eposta = :eposta
            """),
            {"eposta": eposta.strip()}
        ).mappings().first()

        if kullanici is None:
            return None

        if not kullanici["aktif"]:
            return None

        if not kullanici["sifre_hash"]:
            return None

        if not password_hash.verify(
            sifre, kullanici["sifre_hash"]
        ):
            return None

        roller = connection.execute(
            text("""
                SELECT r.rol_adi
                FROM dbo.KullaniciRol kr
                INNER JOIN dbo.Rol r
                    ON kr.rol_id = r.rol_id
                WHERE kr.kullanici_id = :id
            """),
            {"id": kullanici["kullanici_id"]}
        ).scalars().all()

        return {
            "kullanici_id": kullanici["kullanici_id"],
            "ad_soyad": kullanici["ad_soyad"],
            "eposta": kullanici["eposta"],
            "roller": list(roller),
            "oturum_surumu": kullanici["oturum_surumu"]
            
        }


if __name__ == "__main__":

    from getpass import getpass

    eposta = input("E-posta: ")
    sifre = getpass("Sifre: ")

    sonuc = kullanici_dogrula(eposta, sifre)

    if sonuc:
        print("\nGiris basarili.")
        print("Kullanici:", sonuc["ad_soyad"])
        print("Roller:", sonuc["roller"])
    else:
        print("\nE-posta veya sifre hatali.")



from fastapi import Request, HTTPException



def aktif_kullanici(request: Request):

    oturum = request.session.get("kullanici")

    if not oturum:

        raise HTTPException(
            status_code=401,
            detail="Oturum açmanız gerekiyor."
        )

    with engine.connect() as connection:

        kullanici = connection.execute(
            text("""
                SELECT
                    kullanici_id,
                    ad_soyad,
                    eposta,
                    aktif,
                    oturum_surumu
                FROM dbo.Kullanici
                WHERE kullanici_id = :id
            """),
            {"id": oturum["kullanici_id"]}
        ).mappings().first()

        if (
            not kullanici
            or not kullanici["aktif"]
            or oturum.get("oturum_surumu")
                != kullanici["oturum_surumu"]
        ):

            request.session.clear()

            raise HTTPException(
                status_code=401,
                detail="Oturumunuz sona erdi. Tekrar giriş yapınız."
            )

        roller = connection.execute(
            text("""
                SELECT r.rol_adi
                FROM dbo.KullaniciRol kr
                INNER JOIN dbo.Rol r
                    ON kr.rol_id = r.rol_id
                WHERE kr.kullanici_id = :id
            """),
            {"id": kullanici["kullanici_id"]}
        ).scalars().all()

    bilgiler = {
        "kullanici_id": kullanici["kullanici_id"],
        "ad_soyad": kullanici["ad_soyad"],
        "eposta": kullanici["eposta"],
        "roller": list(roller),
        "oturum_surumu": kullanici["oturum_surumu"]
    }

    request.session["kullanici"] = bilgiler

    return bilgiler


def yetki_kontrol(request: Request, *izinli_roller):

    kullanici = aktif_kullanici(request)

    if not any(
        rol in kullanici["roller"]
        for rol in izinli_roller
    ):
        raise HTTPException(
            status_code=403,
            detail="Bu işlem için yetkiniz bulunmuyor."
        )

    return kullanici
