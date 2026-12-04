
import os
import secrets

from fastapi import FastAPI, Request, HTTPException, Form
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.responses import RedirectResponse, JSONResponse
from starlette.middleware.sessions import SessionMiddleware
from dotenv import load_dotenv
from sqlalchemy import text
from database import engine

from auth import (
    kullanici_dogrula,
    aktif_kullanici,
    yetki_kontrol
)

load_dotenv()

app = FastAPI(
    title="Kampüs Teknik Destek Sistemi",
    version="1.0.0"
)

app.mount(
    "/static",
    StaticFiles(directory="static"),
    name="static"
)

templates = Jinja2Templates(directory="templates")


@app.middleware("http")
async def sayfa_koruma(request: Request, call_next):

    yol = request.url.path

    if yol == "/login" or yol.startswith("/static/"):
        return await call_next(request)

    if not request.session.get("kullanici"):

        if yol.startswith("/api/"):
            return JSONResponse(
                status_code=401,
                content={"detail": "Giriş yapmanız gerekiyor."}
            )

        return RedirectResponse("/login", status_code=303)

    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"

    return response


app.add_middleware(
    SessionMiddleware,
    secret_key=os.environ["SESSION_SECRET"],
    session_cookie="kampus_oturum",
    max_age=3600,
    same_site="lax",
    https_only=False
)


def ariza_erisim_kosulu(kullanici):

    if "Yönetici" in kullanici["roller"]:
        return "1 = 1"

    if "Teknik Destek" in kullanici["roller"]:
        return """
            (
                t.bildiren_kullanici_id = :kullanici_id
                OR EXISTS (
                    SELECT 1
                    FROM dbo.ArizaAtama aa
                    WHERE aa.talep_id = t.talep_id
                      AND aa.teknisyen_kullanici_id = :kullanici_id
                      AND aa.bitis_tarihi IS NULL
                )
            )
        """

    if "Personel" in kullanici["roller"]:
        return "t.bildiren_kullanici_id = :kullanici_id"

    return "1 = 0"


@app.get("/")
def ana_sayfa(request: Request):

    aktif_kullanici(request)

    return templates.TemplateResponse(
        request=request,
        name="dashboard.html"
    )


@app.get("/api/dashboard")
def dashboard(request: Request):

    kullanici = aktif_kullanici(request)
    roller = kullanici["roller"]
    kosul = ariza_erisim_kosulu(kullanici)

    with engine.connect() as connection:

        if "Yönetici" in roller:
            sonuc = connection.execute(
                text("SELECT * FROM dbo.vw_DashboardIstatistik")
            ).mappings().one()

            return dict(sonuc)

        sonuc = connection.execute(
            text(f"""
                SELECT
                    COUNT(*) AS toplam_ariza,

                    COALESCE(SUM(
                        CASE WHEN t.durum_id = 1
                        THEN 1 ELSE 0 END
                    ), 0) AS acik_ariza,

                    COALESCE(SUM(
                        CASE WHEN t.durum_id IN (1, 2, 3, 4)
                        THEN 1 ELSE 0 END
                    ), 0) AS devam_eden_ariza,

                    COALESCE(SUM(
                        CASE WHEN t.durum_id IN (5, 6)
                        THEN 1 ELSE 0 END
                    ), 0) AS tamamlanan_ariza

                FROM dbo.ArizaTalebi t
                WHERE {kosul}
            """),
            {"kullanici_id": kullanici["kullanici_id"]}
        ).mappings().one()

        istatistik = dict(sonuc)

        if "Teknik Destek" in roller:

            cihazlar = connection.execute(
                text("""
                    SELECT
                        toplam_cihaz,
                        aktif_cihaz,
                        bakimdaki_cihaz,
                        toplam_bakim
                    FROM dbo.vw_DashboardIstatistik
                """)
            ).mappings().one()

            istatistik.update(dict(cihazlar))

        return istatistik


@app.get("/api/arizalar")
def arizalari_listele(request: Request):

    kullanici = aktif_kullanici(request)
    kosul = ariza_erisim_kosulu(kullanici)

    with engine.connect() as connection:

        result = connection.execute(
            text(f"""
                SELECT v.*
                FROM dbo.vw_ArizaDetay v
                INNER JOIN dbo.ArizaTalebi t
                    ON v.talep_id = t.talep_id
                WHERE {kosul}
                ORDER BY v.olusturma_tarihi DESC,
                         v.talep_id DESC
            """),
            {"kullanici_id": kullanici["kullanici_id"]}
        )

        return [dict(row) for row in result.mappings()]


@app.get("/arizalar")
def arizalar_sayfasi(request: Request):

    aktif_kullanici(request)

    return templates.TemplateResponse(
        request=request,
        name="arizalar.html"
    )


@app.get("/api/arizalar/{talep_id}")
def ariza_detay(talep_id: int, request: Request):

    kullanici = aktif_kullanici(request)
    kosul = ariza_erisim_kosulu(kullanici)

    with engine.connect() as connection:

        ariza = connection.execute(
            text(f"""
                SELECT v.*
                FROM dbo.vw_ArizaDetay v
                INNER JOIN dbo.ArizaTalebi t
                    ON v.talep_id = t.talep_id
                WHERE v.talep_id = :talep_id
                  AND ({kosul})
            """),
            {
                "talep_id": talep_id,
                "kullanici_id": kullanici["kullanici_id"]
            }
        ).mappings().first()

        if ariza is None:
            raise HTTPException(
                status_code=404,
                detail="Arıza kaydı bulunamadı."
            )

        hareketler = connection.execute(
            text("""
                SELECT
                    h.hareket_id,
                    k.ad_soyad AS islem_yapan,
                    d1.durum_adi AS onceki_durum,
                    d2.durum_adi AS yeni_durum,
                    h.aciklama,
                    h.islem_tarihi
                FROM dbo.ArizaHareket h
                INNER JOIN dbo.Kullanici k
                    ON h.islem_yapan_kullanici_id = k.kullanici_id
                LEFT JOIN dbo.TalepDurum d1
                    ON h.onceki_durum_id = d1.durum_id
                LEFT JOIN dbo.TalepDurum d2
                    ON h.yeni_durum_id = d2.durum_id
                WHERE h.talep_id = :talep_id
                ORDER BY h.islem_tarihi DESC,
                         h.hareket_id DESC
            """),
            {"talep_id": talep_id}
        ).mappings().all()

        return {
            "ariza": dict(ariza),
            "hareketler": [
                dict(hareket)
                for hareket in hareketler
            ]
        }


@app.get("/login")
def login_sayfasi(request: Request):

    if request.session.get("kullanici"):
        return RedirectResponse("/", status_code=303)

    csrf = request.session.get("csrf")

    if not csrf:
        csrf = secrets.token_urlsafe(32)
        request.session["csrf"] = csrf

    return templates.TemplateResponse(
        request=request,
        name="login.html",
        context={
            "hata": None,
            "csrf": csrf
        },
        headers={"Cache-Control": "no-store"}
    )


@app.post("/login")
def login_islemi(
    request: Request,
    eposta: str = Form(...),
    sifre: str = Form(...),
    csrf: str = Form(...)
):

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):
        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    kullanici = kullanici_dogrula(eposta, sifre)

    if kullanici is None:

        return templates.TemplateResponse(
            request=request,
            name="login.html",
            context={
                "hata": "E-posta veya şifre hatalı.",
                "csrf": csrf
            },
            headers={"Cache-Control": "no-store"},
            status_code=401
        )

    with engine.begin() as connection:

        connection.execute(
            text("""
                UPDATE dbo.Kullanici
                SET son_giris_tarihi = SYSUTCDATETIME()
                WHERE kullanici_id = :id
            """),
            {"id": kullanici["kullanici_id"]}
        )

    request.session.clear()

    request.session["kullanici"] = kullanici
    request.session["csrf"] = secrets.token_urlsafe(32)

    return RedirectResponse("/", status_code=303)


@app.post("/logout")
def logout(request: Request, csrf: str = Form(...)):

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):
        raise HTTPException(
            status_code=403,
            detail="Geçersiz istek."
        )

    request.session.clear()

    return RedirectResponse("/login", status_code=303)


@app.get("/api/ben")
def kullanici_bilgileri(request: Request):

    return aktif_kullanici(request)


@app.get("/api/yonetici-test")
def yonetici_test(request: Request):

    kullanici = yetki_kontrol(request, "Yönetici")

    return {
        "mesaj": "Yönetici erişimi başarılı.",
        "kullanici": kullanici["ad_soyad"]
    }


@app.get("/api/ariza-form-verileri")
def ariza_form_verileri(request: Request):

    yetki_kontrol(
        request,
        "Personel",
        "Teknik Destek",
        "Yönetici"
    )

    with engine.connect() as connection:

        konumlar = connection.execute(
            text("""
                SELECT
                    konum_id,
                    kampus_adi,
                    bina_adi,
                    kat_no,
                    oda_no
                FROM dbo.Konum
                ORDER BY kampus_adi, bina_adi, oda_no
            """)
        ).mappings().all()

        cihazlar = connection.execute(
            text("""
                SELECT
                    varlik_id,
                    konum_id,
                    envanter_kodu,
                    marka,
                    model
                FROM dbo.Varlik
                ORDER BY envanter_kodu
            """)
        ).mappings().all()

        kategoriler = connection.execute(
            text("""
                SELECT
                    kategori_id,
                    kategori_adi
                FROM dbo.ArizaKategori
                ORDER BY kategori_adi
            """)
        ).mappings().all()

        return {
            "konumlar": [dict(k) for k in konumlar],
            "cihazlar": [dict(c) for c in cihazlar],
            "kategoriler": [dict(k) for k in kategoriler]
        }



@app.post("/api/arizalar")
def yeni_ariza_olustur(
    request: Request,
    baslik: str = Form(...),
    aciklama: str = Form(...),
    konum_id: int = Form(...),
    kategori_id: int = Form(...),
    oncelik: str = Form("Orta"),
    varlik_id: int | None = Form(None),
    csrf: str = Form(...)
):

    kullanici = yetki_kontrol(
        request,
        "Personel",
        "Teknik Destek",
        "Yönetici"
    )

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):
        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    baslik = baslik.strip()
    aciklama = aciklama.strip()

    if not baslik or not aciklama:
        raise HTTPException(
            status_code=400,
            detail="Başlık ve açıklama boş bırakılamaz."
        )

    if oncelik not in [
        "Düşük", "Orta", "Yüksek", "Kritik"
    ]:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz öncelik değeri."
        )

    try:
        with engine.begin() as connection:

            result = connection.execute(
                text("""
                    EXEC dbo.sp_ArizaOlustur
                        @bildiren_kullanici_id = :kullanici_id,
                        @varlik_id = :varlik_id,
                        @konum_id = :konum_id,
                        @kategori_id = :kategori_id,
                        @baslik = :baslik,
                        @aciklama = :aciklama,
                        @oncelik = :oncelik
                """),
                {
                    "kullanici_id": kullanici["kullanici_id"],
                    "varlik_id": varlik_id,
                    "konum_id": konum_id,
                    "kategori_id": kategori_id,
                    "baslik": baslik,
                    "aciklama": aciklama,
                    "oncelik": oncelik
                }
            )

            yeni_id = result.scalar_one()

        return {
            "mesaj": "Arıza başarıyla oluşturuldu.",
            "talep_id": yeni_id
        }

    except Exception as hata:

        print("Arıza oluşturma hatası:", hata)

        raise HTTPException(
            status_code=400,
            detail="Arıza oluşturulamadı. Bilgileri kontrol edin."
        )



@app.get("/api/teknisyenler")
def teknisyenleri_listele(request: Request):

    yetki_kontrol(request, "Yönetici")

    with engine.connect() as connection:

        result = connection.execute(
            text("""
                SELECT DISTINCT
                    k.kullanici_id,
                    k.ad_soyad,
                    k.eposta
                FROM dbo.Kullanici k
                INNER JOIN dbo.KullaniciRol kr
                    ON k.kullanici_id = kr.kullanici_id
                INNER JOIN dbo.Rol r
                    ON kr.rol_id = r.rol_id
                WHERE r.rol_adi = N'Teknik Destek'
                  AND k.aktif = 1
                ORDER BY k.ad_soyad
            """)
        ).mappings().all()

        return [dict(row) for row in result]



@app.post("/api/arizalar/{talep_id}/ata")
def ariza_ata(
    talep_id: int,
    request: Request,
    teknisyen_id: int = Form(...),
    csrf: str = Form(...)
):

    kullanici = yetki_kontrol(request, "Yönetici")

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):
        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    try:

        with engine.begin() as connection:

            connection.execute(
                text("""
                    EXEC dbo.sp_ArizaAta
                        @talep_id = :talep_id,
                        @teknisyen_id = :teknisyen_id,
                        @yonetici_id = :yonetici_id
                """),
                {
                    "talep_id": talep_id,
                    "teknisyen_id": teknisyen_id,
                    "yonetici_id": kullanici["kullanici_id"]
                }
            )

        return {
            "mesaj": "Teknisyen başarıyla atandı.",
            "talep_id": talep_id
        }

    except Exception as hata:

        print("Teknisyen atama hatası:", hata)

        raise HTTPException(
            status_code=400,
            detail="Teknisyen atanamadı. Arıza durumunu ve teknisyeni kontrol edin."
        )



@app.post("/api/arizalar/{talep_id}/durum")
def ariza_durum_guncelle(
    talep_id: int,
    request: Request,
    yeni_durum_id: int = Form(...),
    aciklama: str = Form(...),
    csrf: str = Form(...)
):

    kullanici = yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):
        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    aciklama = aciklama.strip()

    if not aciklama:
        raise HTTPException(
            status_code=400,
            detail="İşlem açıklaması boş bırakılamaz."
        )

    if yeni_durum_id not in [3, 4, 5, 6]:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz arıza durumu."
        )

    if yeni_durum_id == 6:
        if "Yönetici" not in kullanici["roller"]:
            raise HTTPException(
                status_code=403,
                detail="Arızayı yalnızca yönetici kapatabilir."
            )

    try:

        with engine.begin() as connection:

            connection.execute(
                text("""
                    EXEC dbo.sp_ArizaDurumGuncelle
                        @talep_id = :talep_id,
                        @kullanici_id = :kullanici_id,
                        @yeni_durum_id = :yeni_durum_id,
                        @aciklama = :aciklama
                """),
                {
                    "talep_id": talep_id,
                    "kullanici_id": kullanici["kullanici_id"],
                    "yeni_durum_id": yeni_durum_id,
                    "aciklama": aciklama
                }
            )

        return {
            "mesaj": "Arıza durumu başarıyla güncellendi.",
            "talep_id": talep_id,
            "yeni_durum_id": yeni_durum_id
        }

    except Exception as hata:

        print("Durum güncelleme hatası:", hata)

        raise HTTPException(
            status_code=400,
            detail="Durum güncellenemedi. Yetkinizi ve arızanın mevcut durumunu kontrol edin."
        )



@app.get("/api/envanter")
def envanter_listele(request: Request):

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    with engine.connect() as connection:

        result = connection.execute(
            text("""
                SELECT *
                FROM dbo.vw_VarlikEnvanteri
                ORDER BY envanter_kodu
            """)
        ).mappings().all()

        return [dict(row) for row in result]



@app.get("/envanter")
def envanter_sayfasi(request: Request):

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    return templates.TemplateResponse(
        request=request,
        name="envanter.html"
    )



@app.get("/api/envanter/{varlik_id}")
def cihaz_detay(varlik_id: int, request: Request):

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    with engine.connect() as connection:

        cihaz = connection.execute(
            text("""
                SELECT
    e.*,
    v.varlik_turu_id,
    v.konum_id
FROM dbo.vw_VarlikEnvanteri e
INNER JOIN dbo.Varlik v
    ON e.varlik_id = v.varlik_id
WHERE e.varlik_id = :id
            """),
            {"id": varlik_id}
        ).mappings().first()

        if cihaz is None:
            raise HTTPException(
                status_code=404,
                detail="Cihaz bulunamadı."
            )

        ag_arayuzleri = connection.execute(
            text("""
                SELECT
                    arayuz_id,
                    arayuz_adi,
                    ip_adresi,
                    mac_adresi
                FROM dbo.AgArayuz
                WHERE varlik_id = :id
                ORDER BY arayuz_id
            """),
            {"id": varlik_id}
        ).mappings().all()

        arizalar = connection.execute(
            text("""
                SELECT
                    t.talep_id,
                    t.baslik,
                    t.oncelik,
                    d.durum_adi,
                    t.olusturma_tarihi,
                    t.kapanis_tarihi
                FROM dbo.ArizaTalebi t
                INNER JOIN dbo.TalepDurum d
                    ON t.durum_id = d.durum_id
                WHERE t.varlik_id = :id
                ORDER BY t.olusturma_tarihi DESC
            """),
            {"id": varlik_id}
        ).mappings().all()

        bakimlar = connection.execute(
            text("""
                SELECT
                    b.bakim_id,
                    b.bakim_turu,
                    b.aciklama,
                    b.bakim_tarihi,
                    b.talep_id,
                    k.ad_soyad AS teknisyen
                FROM dbo.BakimKaydi b
                INNER JOIN dbo.Kullanici k
                    ON b.teknisyen_kullanici_id = k.kullanici_id
                WHERE b.varlik_id = :id
                ORDER BY b.bakim_tarihi DESC
            """),
            {"id": varlik_id}
        ).mappings().all()

        return {
            "cihaz": dict(cihaz),
            "ag_arayuzleri": [
                dict(row) for row in ag_arayuzleri
            ],
            "arizalar": [
                dict(row) for row in arizalar
            ],
            "bakimlar": [
                dict(row) for row in bakimlar
            ]
        }



@app.get("/api/cihaz-form-verileri")
def cihaz_form_verileri(request: Request):

    yetki_kontrol(request, "Yönetici")

    with engine.connect() as connection:

        turler = connection.execute(
            text("""
                SELECT varlik_turu_id, tur_adi
                FROM dbo.VarlikTuru
                ORDER BY tur_adi
            """)
        ).mappings().all()

        konumlar = connection.execute(
            text("""
                SELECT
                    konum_id,
                    kampus_adi,
                    bina_adi,
                    kat_no,
                    oda_no
                FROM dbo.Konum
                ORDER BY bina_adi, oda_no
            """)
        ).mappings().all()

        return {
            "turler": [dict(row) for row in turler],
            "konumlar": [dict(row) for row in konumlar]
        }



@app.post("/api/envanter")
def yeni_cihaz_olustur(
    request: Request,
    varlik_turu_id: int = Form(...),
    konum_id: int = Form(...),
    envanter_kodu: str = Form(...),
    marka: str = Form(...),
    model: str = Form(...),
    seri_no: str = Form(...),
    satin_alma_tarihi: str = Form(""),
    garanti_ay: int | None = Form(None),
    satin_alma_bedeli: str = Form(""),
    ek_aciklama: str = Form(""),
    csrf: str = Form(...)
):

    from datetime import date
    from decimal import Decimal, InvalidOperation
    from sqlalchemy.exc import IntegrityError, SQLAlchemyError

    yetki_kontrol(request, "Yönetici")

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):
        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    envanter_kodu = envanter_kodu.strip()
    marka = marka.strip()
    model = model.strip()
    seri_no = seri_no.strip()

    if not all([envanter_kodu, marka, model, seri_no]):
        raise HTTPException(
            status_code=400,
            detail="Zorunlu alanları doldurunuz."
        )

    if garanti_ay is not None and not 0 <= garanti_ay <= 32767:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz garanti süresi."
        )

    try:
        tarih = (
            date.fromisoformat(satin_alma_tarihi)
            if satin_alma_tarihi else None
        )

        bedel = (
            Decimal(satin_alma_bedeli)
            if satin_alma_bedeli.strip() else None
        )

        if bedel is not None:
            if not bedel.is_finite() or bedel < 0:
                raise ValueError()

            if bedel > Decimal("9999999999.99"):
                raise ValueError()

    except (ValueError, InvalidOperation):
        raise HTTPException(
            status_code=400,
            detail="Satın alma tarihi veya bedeli geçersiz."
        )

    try:

        with engine.begin() as connection:

            mevcut = connection.execute(
                text("""
                    SELECT varlik_id
                    FROM dbo.Varlik
                    WHERE envanter_kodu = :kod
                """),
                {"kod": envanter_kodu}
            ).first()

            if mevcut:
                raise HTTPException(
                    status_code=409,
                    detail="Bu envanter kodu zaten kullanılıyor."
                )

            sonuc = connection.execute(
                text("""
                    INSERT INTO dbo.Varlik (
                        varlik_turu_id,
                        konum_id,
                        envanter_kodu,
                        marka,
                        model,
                        seri_no,
                        satin_alma_tarihi,
                        durum,
                        garanti_ay,
                        satin_alma_bedeli,
                        ek_aciklama
                    )

                    OUTPUT INSERTED.varlik_id

                    VALUES (
                        :varlik_turu_id,
                        :konum_id,
                        :envanter_kodu,
                        :marka,
                        :model,
                        :seri_no,
                        :satin_alma_tarihi,
                        N'Aktif',
                        :garanti_ay,
                        :satin_alma_bedeli,
                        :ek_aciklama
                    )
                """),
                {
                    "varlik_turu_id": varlik_turu_id,
                    "konum_id": konum_id,
                    "envanter_kodu": envanter_kodu,
                    "marka": marka,
                    "model": model,
                    "seri_no": seri_no,
                    "satin_alma_tarihi": tarih,
                    "garanti_ay": garanti_ay,
                    "satin_alma_bedeli": bedel,
                    "ek_aciklama": ek_aciklama.strip() or None
                }
            )

            yeni_id = sonuc.scalar_one()

        return {
            "mesaj": "Cihaz başarıyla oluşturuldu.",
            "varlik_id": yeni_id
        }

    except IntegrityError as hata:

        print("Cihaz kayıt kısıtlama hatası:", hata)

        raise HTTPException(
            status_code=409,
            detail="Cihaz bilgileri veritabanı kurallarına uymuyor."
        )

    except SQLAlchemyError as hata:

        print("Cihaz oluşturma hatası:", hata)

        raise HTTPException(
            status_code=500,
            detail="Cihaz kaydedilemedi."
        )



@app.put("/api/envanter/{varlik_id}")
def cihaz_guncelle(
    varlik_id: int,
    request: Request,
    varlik_turu_id: int = Form(...),
    konum_id: int = Form(...),
    envanter_kodu: str = Form(...),
    marka: str = Form(...),
    model: str = Form(...),
    seri_no: str = Form(...),
    durum: str = Form(...),
    satin_alma_tarihi: str = Form(""),
    garanti_ay: int | None = Form(None),
    satin_alma_bedeli: str = Form(""),
    ek_aciklama: str = Form(""),
    csrf: str = Form(...)
):

    from datetime import date
    from decimal import Decimal, InvalidOperation
    from sqlalchemy.exc import IntegrityError, SQLAlchemyError

    yetki_kontrol(request, "Yönetici")

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):
        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    envanter_kodu = envanter_kodu.strip()
    marka = marka.strip()
    model = model.strip()
    seri_no = seri_no.strip()

    if not all([envanter_kodu, marka, model, seri_no]):
        raise HTTPException(
            status_code=400,
            detail="Zorunlu alanları doldurunuz."
        )

    if durum not in ["Aktif", "Bakımda", "Hurda"]:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz cihaz durumu."
        )

    if garanti_ay is not None and not 0 <= garanti_ay <= 32767:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz garanti süresi."
        )

    if len(ek_aciklama.strip()) > 500:
        raise HTTPException(
            status_code=400,
            detail="Açıklama en fazla 500 karakter olabilir."
        )

    try:

        tarih = (
            date.fromisoformat(satin_alma_tarihi)
            if satin_alma_tarihi else None
        )

        bedel = (
            Decimal(satin_alma_bedeli)
            if satin_alma_bedeli.strip() else None
        )

        if bedel is not None:

            if not bedel.is_finite() or bedel < 0:
                raise ValueError()

            if bedel > Decimal("9999999999.99"):
                raise ValueError()

    except (ValueError, InvalidOperation):

        raise HTTPException(
            status_code=400,
            detail="Satın alma tarihi veya bedeli geçersiz."
        )

    try:

        with engine.begin() as connection:

            mevcut = connection.execute(
                text("""
                    SELECT varlik_id
                    FROM dbo.Varlik
                    WHERE varlik_id = :id
                """),
                {"id": varlik_id}
            ).first()

            if not mevcut:
                raise HTTPException(
                    status_code=404,
                    detail="Cihaz bulunamadı."
                )

            tekrar = connection.execute(
                text("""
                    SELECT varlik_id
                    FROM dbo.Varlik
                    WHERE envanter_kodu = :kod
                      AND varlik_id <> :id
                """),
                {
                    "kod": envanter_kodu,
                    "id": varlik_id
                }
            ).first()

            if tekrar:
                raise HTTPException(
                    status_code=409,
                    detail="Bu envanter kodu başka cihazda kullanılıyor."
                )

            connection.execute(
                text("""
                    UPDATE dbo.Varlik
                    SET
                        varlik_turu_id = :varlik_turu_id,
                        konum_id = :konum_id,
                        envanter_kodu = :envanter_kodu,
                        marka = :marka,
                        model = :model,
                        seri_no = :seri_no,
                        durum = :durum,
                        satin_alma_tarihi = :satin_alma_tarihi,
                        garanti_ay = :garanti_ay,
                        satin_alma_bedeli = :satin_alma_bedeli,
                        ek_aciklama = :ek_aciklama
                    WHERE varlik_id = :varlik_id
                """),
                {
                    "varlik_id": varlik_id,
                    "varlik_turu_id": varlik_turu_id,
                    "konum_id": konum_id,
                    "envanter_kodu": envanter_kodu,
                    "marka": marka,
                    "model": model,
                    "seri_no": seri_no,
                    "durum": durum,
                    "satin_alma_tarihi": tarih,
                    "garanti_ay": garanti_ay,
                    "satin_alma_bedeli": bedel,
                    "ek_aciklama": ek_aciklama.strip() or None
                }
            )

        return {
            "mesaj": "Cihaz başarıyla güncellendi.",
            "varlik_id": varlik_id
        }

    except IntegrityError as hata:

        print("Cihaz güncelleme kısıtlama hatası:", hata)

        raise HTTPException(
            status_code=409,
            detail="Cihaz bilgileri veritabanı kurallarına uymuyor."
        )

    except SQLAlchemyError as hata:

        print("Cihaz güncelleme hatası:", hata)

        raise HTTPException(
            status_code=500,
            detail="Cihaz güncellenemedi."
        )



@app.get("/api/ag")
def ag_arayuzlerini_listele(request: Request):

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    with engine.connect() as connection:

        result = connection.execute(
            text("""
                SELECT
                    a.arayuz_id,
                    a.varlik_id,
                    v.envanter_kodu,
                    v.marka,
                    v.model,
                    t.tur_adi AS cihaz_turu,
                    a.arayuz_adi,
                    a.ip_adresi,
                    a.mac_adresi,
                    k.kampus_adi,
                    k.bina_adi,
                    k.oda_no,
                    v.durum
                FROM dbo.AgArayuz a
                INNER JOIN dbo.Varlik v
                    ON a.varlik_id = v.varlik_id
                INNER JOIN dbo.VarlikTuru t
                    ON v.varlik_turu_id = t.varlik_turu_id
                INNER JOIN dbo.Konum k
                    ON v.konum_id = k.konum_id
                ORDER BY v.envanter_kodu, a.arayuz_id
            """)
        ).mappings().all()

        return [dict(row) for row in result]



@app.get("/ag")
def ag_sayfasi(request: Request):

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    return templates.TemplateResponse(
        request=request,
        name="ag.html"
    )



@app.get("/api/ag-form-verileri")
def ag_form_verileri(request: Request):

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    with engine.connect() as connection:

        cihazlar = connection.execute(
            text("""
                SELECT
                    varlik_id,
                    envanter_kodu,
                    marka,
                    model,
                    durum
                FROM dbo.Varlik
                WHERE durum <> N'Hurda'
                ORDER BY envanter_kodu
            """)
        ).mappings().all()

        return {
            "cihazlar": [dict(row) for row in cihazlar]
        }



def ag_adreslerini_dogrula(ip_adresi, mac_adresi):

    import ipaddress
    import re

    ip_adresi = ip_adresi.strip()
    mac_adresi = mac_adresi.strip().upper()

    if ip_adresi:

        try:
            ip_adresi = str(
                ipaddress.ip_address(ip_adresi)
            )

        except ValueError:

            raise HTTPException(
                status_code=400,
                detail="Geçersiz IP adresi."
            )

    else:
        ip_adresi = None

    mac_adresi = mac_adresi.replace("-", ":")

    if not re.fullmatch(
        r"(?:[0-9A-F]{2}:){5}[0-9A-F]{2}",
        mac_adresi
    ):

        raise HTTPException(
            status_code=400,
            detail="Geçersiz MAC adresi."
        )

    return ip_adresi, mac_adresi


@app.post("/api/ag")
def yeni_ag_arayuzu(
    request: Request,
    varlik_id: int = Form(...),
    arayuz_adi: str = Form(...),
    ip_adresi: str = Form(""),
    mac_adresi: str = Form(...),
    csrf: str = Form(...)
):

    from sqlalchemy.exc import IntegrityError, SQLAlchemyError

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):

        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    arayuz_adi = arayuz_adi.strip()

    if not arayuz_adi:

        raise HTTPException(
            status_code=400,
            detail="Arayüz adı boş bırakılamaz."
        )

    ip_adresi, mac_adresi = ag_adreslerini_dogrula(
        ip_adresi,
        mac_adresi
    )

    try:

        with engine.begin() as connection:

            cihaz = connection.execute(
                text("""
                    SELECT varlik_id
                    FROM dbo.Varlik WITH (UPDLOCK, HOLDLOCK)
                    WHERE varlik_id = :id
                      AND durum <> N'Hurda'
                """),
                {"id": varlik_id}
            ).first()

            if not cihaz:

                raise HTTPException(
                    status_code=404,
                    detail="Uygun cihaz bulunamadı."
                )

            tekrar = connection.execute(
                text("""
                    SELECT arayuz_id
                    FROM dbo.AgArayuz WITH (UPDLOCK, HOLDLOCK)
                    WHERE varlik_id = :id
                      AND arayuz_adi = :ad
                """),
                {
                    "id": varlik_id,
                    "ad": arayuz_adi
                }
            ).first()

            if tekrar:

                raise HTTPException(
                    status_code=409,
                    detail="Bu cihazda aynı arayüz adı mevcut."
                )

            mac_kontrol = connection.execute(
                text("""
                    SELECT arayuz_id
                    FROM dbo.AgArayuz WITH (UPDLOCK, HOLDLOCK)
                    WHERE UPPER(REPLACE(mac_adresi, '-', ':')) = :mac
                """),
                {"mac": mac_adresi}
            ).first()

            if mac_kontrol:

                raise HTTPException(
                    status_code=409,
                    detail="Bu MAC adresi zaten kullanılıyor."
                )

            if ip_adresi:

                ip_kontrol = connection.execute(
                    text("""
                        SELECT arayuz_id
                        FROM dbo.AgArayuz WITH (UPDLOCK, HOLDLOCK)
                        WHERE ip_adresi = :ip
                    """),
                    {"ip": ip_adresi}
                ).first()

                if ip_kontrol:

                    raise HTTPException(
                        status_code=409,
                        detail="Bu IP adresi zaten kullanılıyor."
                    )

            sonuc = connection.execute(
                text("""
                    INSERT INTO dbo.AgArayuz (
                        varlik_id,
                        arayuz_adi,
                        ip_adresi,
                        mac_adresi
                    )

                    OUTPUT INSERTED.arayuz_id

                    VALUES (
                        :varlik_id,
                        :arayuz_adi,
                        :ip_adresi,
                        :mac_adresi
                    )
                """),
                {
                    "varlik_id": varlik_id,
                    "arayuz_adi": arayuz_adi,
                    "ip_adresi": ip_adresi,
                    "mac_adresi": mac_adresi
                }
            )

            yeni_id = sonuc.scalar_one()

        return {
            "mesaj": "Ağ arayüzü başarıyla oluşturuldu.",
            "arayuz_id": yeni_id
        }

    except IntegrityError as hata:

        print("Ağ kayıt kısıtlama hatası:", hata)

        raise HTTPException(
            status_code=409,
            detail="Ağ bilgileri veritabanı kurallarına uymuyor."
        )

    except SQLAlchemyError as hata:

        print("Ağ kayıt hatası:", hata)

        raise HTTPException(
            status_code=500,
            detail="Ağ arayüzü kaydedilemedi."
        )



@app.put("/api/ag/{arayuz_id}")
def ag_arayuzu_guncelle(
    arayuz_id: int,
    request: Request,
    arayuz_adi: str = Form(...),
    ip_adresi: str = Form(""),
    mac_adresi: str = Form(...),
    csrf: str = Form(...)
):

    from sqlalchemy.exc import IntegrityError, SQLAlchemyError

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):

        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    arayuz_adi = arayuz_adi.strip()

    if not arayuz_adi:

        raise HTTPException(
            status_code=400,
            detail="Arayüz adı boş bırakılamaz."
        )

    ip_adresi, mac_adresi = ag_adreslerini_dogrula(
        ip_adresi,
        mac_adresi
    )

    try:

        with engine.begin() as connection:

            mevcut = connection.execute(
                text("""
                    SELECT varlik_id
                    FROM dbo.AgArayuz WITH (UPDLOCK, HOLDLOCK)
                    WHERE arayuz_id = :id
                """),
                {"id": arayuz_id}
            ).mappings().first()

            if not mevcut:

                raise HTTPException(
                    status_code=404,
                    detail="Ağ arayüzü bulunamadı."
                )

            tekrar = connection.execute(
                text("""
                    SELECT arayuz_id
                    FROM dbo.AgArayuz WITH (UPDLOCK, HOLDLOCK)
                    WHERE varlik_id = :varlik_id
                      AND arayuz_adi = :ad
                      AND arayuz_id <> :id
                """),
                {
                    "varlik_id": mevcut["varlik_id"],
                    "ad": arayuz_adi,
                    "id": arayuz_id
                }
            ).first()

            if tekrar:

                raise HTTPException(
                    status_code=409,
                    detail="Bu cihazda aynı arayüz adı mevcut."
                )

            mac_kontrol = connection.execute(
                text("""
                    SELECT arayuz_id
                    FROM dbo.AgArayuz WITH (UPDLOCK, HOLDLOCK)
                    WHERE UPPER(REPLACE(mac_adresi, '-', ':')) = :mac
                      AND arayuz_id <> :id
                """),
                {
                    "mac": mac_adresi,
                    "id": arayuz_id
                }
            ).first()

            if mac_kontrol:

                raise HTTPException(
                    status_code=409,
                    detail="Bu MAC adresi başka arayüzde kullanılıyor."
                )

            if ip_adresi:

                ip_kontrol = connection.execute(
                    text("""
                        SELECT arayuz_id
                        FROM dbo.AgArayuz WITH (UPDLOCK, HOLDLOCK)
                        WHERE ip_adresi = :ip
                          AND arayuz_id <> :id
                    """),
                    {
                        "ip": ip_adresi,
                        "id": arayuz_id
                    }
                ).first()

                if ip_kontrol:

                    raise HTTPException(
                        status_code=409,
                        detail="Bu IP adresi başka arayüzde kullanılıyor."
                    )

            connection.execute(
                text("""
                    UPDATE dbo.AgArayuz
                    SET
                        arayuz_adi = :ad,
                        ip_adresi = :ip,
                        mac_adresi = :mac
                    WHERE arayuz_id = :id
                """),
                {
                    "ad": arayuz_adi,
                    "ip": ip_adresi,
                    "mac": mac_adresi,
                    "id": arayuz_id
                }
            )

        return {
            "mesaj": "Ağ arayüzü başarıyla güncellendi.",
            "arayuz_id": arayuz_id
        }

    except IntegrityError as hata:

        print("Ağ güncelleme kısıtlama hatası:", hata)

        raise HTTPException(
            status_code=409,
            detail="Ağ bilgileri veritabanı kurallarına uymuyor."
        )

    except SQLAlchemyError as hata:

        print("Ağ güncelleme hatası:", hata)

        raise HTTPException(
            status_code=500,
            detail="Ağ arayüzü güncellenemedi."
        )



@app.delete("/api/ag/{arayuz_id}")
def ag_arayuzu_sil(
    arayuz_id: int,
    request: Request,
    csrf: str = Form(...)
):

    from sqlalchemy.exc import SQLAlchemyError

    yetki_kontrol(request, "Yönetici")

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):

        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    try:

        with engine.begin() as connection:

            sonuc = connection.execute(
                text("""
                    DELETE FROM dbo.AgArayuz
                    OUTPUT DELETED.arayuz_id
                    WHERE arayuz_id = :id
                """),
                {"id": arayuz_id}
            ).scalar_one_or_none()

            if sonuc is None:

                raise HTTPException(
                    status_code=404,
                    detail="Ağ arayüzü bulunamadı."
                )

        return {
            "mesaj": "Ağ arayüzü başarıyla silindi.",
            "arayuz_id": arayuz_id
        }

    except SQLAlchemyError as hata:

        print("Ağ arayüzü silme hatası:", hata)

        raise HTTPException(
            status_code=500,
            detail="Ağ arayüzü silinemedi."
        )



@app.get("/api/bakim")
def bakim_kayitlarini_listele(request: Request):

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    with engine.connect() as connection:

        result = connection.execute(
            text("""
                SELECT
                    b.bakim_id,
                    b.varlik_id,
                    v.envanter_kodu,
                    v.marka,
                    v.model,
                    vt.tur_adi AS cihaz_turu,
                    v.durum AS cihaz_durumu,
                    k.bina_adi,
                    k.oda_no,
                    b.teknisyen_kullanici_id,
                    u.ad_soyad AS teknisyen,
                    b.bakim_turu,
                    b.aciklama,
                    b.bakim_tarihi,
                    b.talep_id,
                    a.baslik AS ariza_basligi
                FROM dbo.BakimKaydi b
                INNER JOIN dbo.Varlik v
                    ON b.varlik_id = v.varlik_id
                INNER JOIN dbo.VarlikTuru vt
                    ON v.varlik_turu_id = vt.varlik_turu_id
                INNER JOIN dbo.Konum k
                    ON v.konum_id = k.konum_id
                INNER JOIN dbo.Kullanici u
                    ON b.teknisyen_kullanici_id = u.kullanici_id
                LEFT JOIN dbo.ArizaTalebi a
                    ON b.talep_id = a.talep_id
                ORDER BY b.bakim_tarihi DESC,
                         b.bakim_id DESC
            """)
        ).mappings().all()

        return [dict(row) for row in result]



@app.get("/api/bakim-istatistik")
def bakim_istatistikleri(request: Request):

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    with engine.connect() as connection:

        result = connection.execute(
            text("""
                SELECT
                    (
                        SELECT COUNT(*)
                        FROM dbo.BakimKaydi
                    ) AS toplam_bakim,

                    (
                        SELECT COUNT(*)
                        FROM dbo.Varlik
                        WHERE durum = N'Bakımda'
                    ) AS bakimdaki_cihaz,

                    (
                        SELECT COUNT(*)
                        FROM dbo.BakimKaydi
                        WHERE bakim_tarihi >= DATEFROMPARTS(
                            YEAR(GETDATE()),
                            MONTH(GETDATE()),
                            1
                        )
                        AND bakim_tarihi < DATEADD(
                            MONTH,
                            1,
                            DATEFROMPARTS(
                                YEAR(GETDATE()),
                                MONTH(GETDATE()),
                                1
                            )
                        )
                    ) AS bu_ay_bakim
            """)
        ).mappings().one()

        return dict(result)



@app.get("/bakim")
def bakim_sayfasi(request: Request):

    yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    return templates.TemplateResponse(
        request=request,
        name="bakim.html"
    )



@app.get("/api/bakim-form-verileri")
def bakim_form_verileri(request: Request):

    kullanici = yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    with engine.connect() as connection:

        cihazlar = connection.execute(
            text("""
                SELECT
                    varlik_id,
                    envanter_kodu,
                    marka,
                    model,
                    durum
                FROM dbo.Varlik
                WHERE durum <> N'Hurda'
                ORDER BY envanter_kodu
            """)
        ).mappings().all()

        teknisyenler = connection.execute(
            text("""
                SELECT DISTINCT
                    k.kullanici_id,
                    k.ad_soyad
                FROM dbo.Kullanici k
                INNER JOIN dbo.KullaniciRol kr
                    ON k.kullanici_id = kr.kullanici_id
                INNER JOIN dbo.Rol r
                    ON kr.rol_id = r.rol_id
                WHERE k.aktif = 1
                  AND r.rol_adi = N'Teknik Destek'
                ORDER BY k.ad_soyad
            """)
        ).mappings().all()

        arizalar = connection.execute(
            text("""
                SELECT
                    talep_id,
                    varlik_id,
                    baslik
                FROM dbo.ArizaTalebi
                WHERE varlik_id IS NOT NULL
                ORDER BY talep_id DESC
            """)
        ).mappings().all()

        turler = connection.execute(
            text("""
                SELECT DISTINCT bakim_turu
                FROM dbo.BakimKaydi
                ORDER BY bakim_turu
            """)
        ).scalars().all()

        yonetici = "Yönetici" in kullanici["roller"]

        if not yonetici:

            teknisyenler = [
                t for t in teknisyenler
                if t["kullanici_id"] == kullanici["kullanici_id"]
            ]

        return {
            "cihazlar": [dict(c) for c in cihazlar],
            "teknisyenler": [dict(t) for t in teknisyenler],
            "arizalar": [dict(a) for a in arizalar],
            "bakim_turleri": list(turler),
            "yonetici": yonetici,
            "kullanici_id": kullanici["kullanici_id"]
        }



@app.post("/api/bakim")
def yeni_bakim_olustur(
    request: Request,
    varlik_id: int = Form(...),
    teknisyen_kullanici_id: int = Form(...),
    bakim_turu: str = Form(...),
    aciklama: str = Form(...),
    bakim_tarihi: str = Form(...),
    talep_id: int | None = Form(None),
    csrf: str = Form(...)
):

    from datetime import date
    from sqlalchemy.exc import IntegrityError, SQLAlchemyError

    kullanici = yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):

        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    if "Yönetici" not in kullanici["roller"]:

        if teknisyen_kullanici_id != kullanici["kullanici_id"]:

            raise HTTPException(
                status_code=403,
                detail="Başka teknisyen adına bakım ekleyemezsiniz."
            )

    bakim_turu = bakim_turu.strip()
    aciklama = aciklama.strip()

    if not bakim_turu or not aciklama:

        raise HTTPException(
            status_code=400,
            detail="Bakım türü ve açıklaması zorunludur."
        )

    try:

        tarih = date.fromisoformat(bakim_tarihi)

        if tarih > date.today():
            raise ValueError()

    except ValueError:

        raise HTTPException(
            status_code=400,
            detail="Geçersiz bakım tarihi."
        )

    try:

        with engine.begin() as connection:

            cihaz = connection.execute(
                text("""
                    SELECT varlik_id
                    FROM dbo.Varlik WITH (UPDLOCK, HOLDLOCK)
                    WHERE varlik_id = :id
                      AND durum <> N'Hurda'
                """),
                {"id": varlik_id}
            ).first()

            if not cihaz:

                raise HTTPException(
                    status_code=404,
                    detail="Uygun cihaz bulunamadı."
                )

            teknisyen = connection.execute(
                text("""
                    SELECT k.kullanici_id
                    FROM dbo.Kullanici k
                    INNER JOIN dbo.KullaniciRol kr
                        ON k.kullanici_id = kr.kullanici_id
                    INNER JOIN dbo.Rol r
                        ON kr.rol_id = r.rol_id
                    WHERE k.kullanici_id = :id
                      AND k.aktif = 1
                      AND r.rol_adi = N'Teknik Destek'
                """),
                {"id": teknisyen_kullanici_id}
            ).first()

            if not teknisyen:

                raise HTTPException(
                    status_code=400,
                    detail="Geçerli teknisyen seçiniz."
                )

            if talep_id is not None:

                ariza = connection.execute(
                    text("""
                        SELECT talep_id
                        FROM dbo.ArizaTalebi
                            WITH (UPDLOCK, HOLDLOCK)
                        WHERE talep_id = :talep_id
                          AND varlik_id = :varlik_id
                    """),
                    {
                        "talep_id": talep_id,
                        "varlik_id": varlik_id
                    }
                ).first()

                if not ariza:

                    raise HTTPException(
                        status_code=400,
                        detail="Arıza talebi seçilen cihaza ait değil."
                    )

            sonuc = connection.execute(
                text("""
                    INSERT INTO dbo.BakimKaydi (
                        varlik_id,
                        teknisyen_kullanici_id,
                        talep_id,
                        bakim_turu,
                        aciklama,
                        bakim_tarihi
                    )

                    OUTPUT INSERTED.bakim_id

                    VALUES (
                        :varlik_id,
                        :teknisyen_id,
                        :talep_id,
                        :bakim_turu,
                        :aciklama,
                        :bakim_tarihi
                    )
                """),
                {
                    "varlik_id": varlik_id,
                    "teknisyen_id": teknisyen_kullanici_id,
                    "talep_id": talep_id,
                    "bakim_turu": bakim_turu,
                    "aciklama": aciklama,
                    "bakim_tarihi": tarih
                }
            )

            yeni_id = sonuc.scalar_one()

        return {
            "mesaj": "Bakım kaydı başarıyla oluşturuldu.",
            "bakim_id": yeni_id
        }

    except IntegrityError as hata:

        print("Bakım kayıt kısıtlama hatası:", hata)

        raise HTTPException(
            status_code=409,
            detail="Bakım bilgileri veritabanı kurallarına uymuyor."
        )

    except SQLAlchemyError as hata:

        print("Bakım kayıt hatası:", hata)

        raise HTTPException(
            status_code=500,
            detail="Bakım kaydı oluşturulamadı."
        )



@app.put("/api/bakim/{bakim_id}")
def bakim_kaydi_guncelle(
    bakim_id: int,
    request: Request,
    bakim_turu: str = Form(...),
    aciklama: str = Form(...),
    bakim_tarihi: str = Form(...),
    talep_id: int | None = Form(None),
    csrf: str = Form(...)
):

    from datetime import date
    from sqlalchemy.exc import IntegrityError, SQLAlchemyError

    kullanici = yetki_kontrol(
        request,
        "Teknik Destek",
        "Yönetici"
    )

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):

        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    bakim_turu = bakim_turu.strip()
    aciklama = aciklama.strip()

    if not bakim_turu or not aciklama:

        raise HTTPException(
            status_code=400,
            detail="Bakım türü ve açıklaması zorunludur."
        )

    try:

        tarih = date.fromisoformat(bakim_tarihi)

        if tarih > date.today():
            raise ValueError()

    except ValueError:

        raise HTTPException(
            status_code=400,
            detail="Geçersiz bakım tarihi."
        )

    try:

        with engine.begin() as connection:

            mevcut = connection.execute(
                text("""
                    SELECT
                        varlik_id,
                        teknisyen_kullanici_id
                    FROM dbo.BakimKaydi
                        WITH (UPDLOCK, HOLDLOCK)
                    WHERE bakim_id = :id
                """),
                {"id": bakim_id}
            ).mappings().first()

            if not mevcut:

                raise HTTPException(
                    status_code=404,
                    detail="Bakım kaydı bulunamadı."
                )

            if "Yönetici" not in kullanici["roller"]:

                if mevcut["teknisyen_kullanici_id"] != kullanici["kullanici_id"]:

                    raise HTTPException(
                        status_code=403,
                        detail="Başka teknisyenin bakım kaydını düzenleyemezsiniz."
                    )

            if talep_id is not None:

                ariza = connection.execute(
                    text("""
                        SELECT talep_id
                        FROM dbo.ArizaTalebi
                            WITH (UPDLOCK, HOLDLOCK)
                        WHERE talep_id = :talep_id
                          AND varlik_id = :varlik_id
                    """),
                    {
                        "talep_id": talep_id,
                        "varlik_id": mevcut["varlik_id"]
                    }
                ).first()

                if not ariza:

                    raise HTTPException(
                        status_code=400,
                        detail="Arıza talebi bu cihaza ait değil."
                    )

            connection.execute(
                text("""
                    UPDATE dbo.BakimKaydi
                    SET
                        bakim_turu = :bakim_turu,
                        aciklama = :aciklama,
                        bakim_tarihi = :bakim_tarihi,
                        talep_id = :talep_id
                    WHERE bakim_id = :bakim_id
                """),
                {
                    "bakim_turu": bakim_turu,
                    "aciklama": aciklama,
                    "bakim_tarihi": tarih,
                    "talep_id": talep_id,
                    "bakim_id": bakim_id
                }
            )

        return {
            "mesaj": "Bakım kaydı başarıyla güncellendi.",
            "bakim_id": bakim_id
        }

    except IntegrityError as hata:

        print("Bakım güncelleme kısıtlama hatası:", hata)

        raise HTTPException(
            status_code=409,
            detail="Bakım bilgileri veritabanı kurallarına uymuyor."
        )

    except SQLAlchemyError as hata:

        print("Bakım güncelleme hatası:", hata)

        raise HTTPException(
            status_code=500,
            detail="Bakım kaydı güncellenemedi."
        )



@app.get("/api/kullanicilar")
def kullanicilari_listele(request: Request):

    yetki_kontrol(request, "Yönetici")

    with engine.connect() as connection:

        result = connection.execute(
            text("""
                SELECT
                    k.kullanici_id,
                    k.ad_soyad,
                    k.eposta,
                    k.birim_id,
                    b.birim_adi,
                    k.aktif,
                    k.kayit_tarihi,
                    k.son_giris_tarihi,

                    (
                        SELECT STRING_AGG(r.rol_adi, N', ')
                        FROM dbo.KullaniciRol kr
                        INNER JOIN dbo.Rol r
                            ON kr.rol_id = r.rol_id
                        WHERE kr.kullanici_id = k.kullanici_id
                    ) AS roller

                FROM dbo.Kullanici k
                LEFT JOIN dbo.Birim b
                    ON k.birim_id = b.birim_id

                ORDER BY k.ad_soyad
            """)
        ).mappings().all()

        return [dict(row) for row in result]



@app.get("/api/kullanici-istatistik")
def kullanici_istatistikleri(request: Request):

    yetki_kontrol(request, "Yönetici")

    with engine.connect() as connection:

        result = connection.execute(
            text("""
                SELECT
                    (
                        SELECT COUNT(*)
                        FROM dbo.Kullanici
                    ) AS toplam_kullanici,

                    (
                        SELECT COUNT(*)
                        FROM dbo.Kullanici
                        WHERE aktif = 1
                    ) AS aktif_kullanici,

                    (
                        SELECT COUNT(*)
                        FROM dbo.Kullanici
                        WHERE aktif = 0
                    ) AS pasif_kullanici,

                    (
                        SELECT COUNT(DISTINCT k.kullanici_id)
                        FROM dbo.Kullanici k
                        INNER JOIN dbo.KullaniciRol kr
                            ON k.kullanici_id = kr.kullanici_id
                        INNER JOIN dbo.Rol r
                            ON kr.rol_id = r.rol_id
                        WHERE r.rol_adi = N'Teknik Destek'
                          AND k.aktif = 1
                    ) AS teknisyen_sayisi,

                    (
                        SELECT COUNT(DISTINCT k.kullanici_id)
                        FROM dbo.Kullanici k
                        INNER JOIN dbo.KullaniciRol kr
                            ON k.kullanici_id = kr.kullanici_id
                        INNER JOIN dbo.Rol r
                            ON kr.rol_id = r.rol_id
                        WHERE r.rol_adi = N'Yönetici'
                          AND k.aktif = 1
                    ) AS yonetici_sayisi
            """)
        ).mappings().one()

        return dict(result)



@app.get("/kullanicilar")
def kullanicilar_sayfasi(request: Request):

    yetki_kontrol(request, "Yönetici")

    return templates.TemplateResponse(
        request=request,
        name="kullanicilar.html"
    )



@app.get("/api/kullanici-form-verileri")
def kullanici_form_verileri(request: Request):

    yetki_kontrol(request, "Yönetici")

    with engine.connect() as connection:

        birimler = connection.execute(
            text("""
                SELECT birim_id, birim_adi
                FROM dbo.Birim
                ORDER BY birim_adi
            """)
        ).mappings().all()

        roller = connection.execute(
            text("""
                SELECT rol_id, rol_adi
                FROM dbo.Rol
                ORDER BY rol_id
            """)
        ).mappings().all()

        return {
            "birimler": [dict(b) for b in birimler],
            "roller": [dict(r) for r in roller]
        }


@app.post("/api/kullanicilar")
def yeni_kullanici_olustur(
    request: Request,
    ad_soyad: str = Form(...),
    eposta: str = Form(...),
    birim_id: int = Form(...),
    sifre: str = Form(...),
    rol_idleri: list[int] = Form(...),
    csrf: str = Form(...)
):

    import re
    from auth import password_hash
    from sqlalchemy.exc import IntegrityError, SQLAlchemyError

    yetki_kontrol(request, "Yönetici")

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):

        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    ad_soyad = ad_soyad.strip()
    eposta = eposta.strip().lower()

    rol_idleri = sorted(set(rol_idleri))

    if not ad_soyad:

        raise HTTPException(
            status_code=400,
            detail="Ad soyad boş bırakılamaz."
        )

    if not re.fullmatch(
        r"[^@\s]+@[^@\s]+\.[^@\s]+",
        eposta
    ):

        raise HTTPException(
            status_code=400,
            detail="Geçersiz e-posta adresi."
        )

    if not 12 <= len(sifre) <= 128:

        raise HTTPException(
            status_code=400,
            detail="Şifre 12-128 karakter arasında olmalıdır."
        )

    if not rol_idleri:

        raise HTTPException(
            status_code=400,
            detail="En az bir rol seçilmelidir."
        )

    sifre_hash = password_hash.hash(sifre)

    try:

        with engine.begin() as connection:

            mevcut = connection.execute(
                text("""
                    SELECT kullanici_id
                    FROM dbo.Kullanici WITH (UPDLOCK, HOLDLOCK)
                    WHERE eposta = :eposta
                """),
                {"eposta": eposta}
            ).first()

            if mevcut:

                raise HTTPException(
                    status_code=409,
                    detail="Bu e-posta adresi zaten kullanılıyor."
                )

            birim = connection.execute(
                text("""
                    SELECT birim_id
                    FROM dbo.Birim
                    WHERE birim_id = :id
                """),
                {"id": birim_id}
            ).first()

            if not birim:

                raise HTTPException(
                    status_code=400,
                    detail="Geçersiz birim seçimi."
                )

            for rol_id in rol_idleri:

                rol = connection.execute(
                    text("""
                        SELECT rol_id
                        FROM dbo.Rol
                        WHERE rol_id = :id
                    """),
                    {"id": rol_id}
                ).first()

                if not rol:

                    raise HTTPException(
                        status_code=400,
                        detail="Geçersiz rol seçimi."
                    )

            sonuc = connection.execute(
                text("""
                    INSERT INTO dbo.Kullanici (
                        birim_id,
                        ad_soyad,
                        eposta,
                        aktif,
                        sifre_hash,
                        kayit_tarihi
                    )

                    OUTPUT INSERTED.kullanici_id

                    VALUES (
                        :birim_id,
                        :ad_soyad,
                        :eposta,
                        1,
                        :sifre_hash,
                        SYSUTCDATETIME()
                    )
                """),
                {
                    "birim_id": birim_id,
                    "ad_soyad": ad_soyad,
                    "eposta": eposta,
                    "sifre_hash": sifre_hash
                }
            )

            yeni_id = sonuc.scalar_one()

            for rol_id in rol_idleri:

                connection.execute(
                    text("""
                        INSERT INTO dbo.KullaniciRol (
                            kullanici_id,
                            rol_id,
                            atanma_tarihi
                        )
                        VALUES (
                            :kullanici_id,
                            :rol_id,
                            SYSUTCDATETIME()
                        )
                    """),
                    {
                        "kullanici_id": yeni_id,
                        "rol_id": rol_id
                    }
                )

        return {
            "mesaj": "Kullanıcı başarıyla oluşturuldu.",
            "kullanici_id": yeni_id
        }

    except IntegrityError:

        raise HTTPException(
            status_code=409,
            detail="Kullanıcı bilgileri veritabanı kurallarına uymuyor."
        )

    except SQLAlchemyError:

        raise HTTPException(
            status_code=500,
            detail="Kullanıcı oluşturulamadı."
        )



@app.put("/api/kullanicilar/{kullanici_id}")
def kullanici_guncelle(
    kullanici_id: int,
    request: Request,
    ad_soyad: str = Form(...),
    eposta: str = Form(...),
    birim_id: int = Form(...),
    aktif: int = Form(...),
    rol_idleri: list[int] = Form(...),
    csrf: str = Form(...)
):

    import re
    from sqlalchemy.exc import IntegrityError, SQLAlchemyError

    yonetici = yetki_kontrol(request, "Yönetici")

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):

        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    ad_soyad = ad_soyad.strip()
    eposta = eposta.strip().lower()

    rol_idleri = sorted(set(rol_idleri))

    if not ad_soyad:

        raise HTTPException(
            status_code=400,
            detail="Ad soyad boş bırakılamaz."
        )

    if not re.fullmatch(
        r"[^@\s]+@[^@\s]+\.[^@\s]+",
        eposta
    ):

        raise HTTPException(
            status_code=400,
            detail="Geçersiz e-posta adresi."
        )

    if aktif not in [0, 1]:

        raise HTTPException(
            status_code=400,
            detail="Geçersiz hesap durumu."
        )

    if not rol_idleri:

        raise HTTPException(
            status_code=400,
            detail="En az bir rol seçilmelidir."
        )

    try:

        with engine.begin() as connection:

            kilit = connection.execute(
                text("""
                    SET NOCOUNT ON;

                    DECLARE @sonuc INT;

                    EXEC @sonuc = sys.sp_getapplock
                        @Resource = N'KullaniciYetkiGuncelleme',
                        @LockMode = 'Exclusive',
                        @LockOwner = 'Transaction',
                        @LockTimeout = 10000;

                    SELECT @sonuc;
                """)
            ).scalar_one()

            if kilit < 0:

                raise HTTPException(
                    status_code=409,
                    detail="Başka bir kullanıcı güncelleniyor."
                )

            mevcut = connection.execute(
                text("""
                    SELECT kullanici_id, aktif
                    FROM dbo.Kullanici WITH (UPDLOCK, HOLDLOCK)
                    WHERE kullanici_id = :id
                """),
                {"id": kullanici_id}
            ).first()

            if not mevcut:

                raise HTTPException(
                    status_code=404,
                    detail="Kullanıcı bulunamadı."
                )

            tekrar = connection.execute(
                text("""
                    SELECT kullanici_id
                    FROM dbo.Kullanici
                    WHERE eposta = :eposta
                      AND kullanici_id <> :id
                """),
                {
                    "eposta": eposta,
                    "id": kullanici_id
                }
            ).first()

            if tekrar:

                raise HTTPException(
                    status_code=409,
                    detail="Bu e-posta başka kullanıcıda mevcut."
                )

            birim = connection.execute(
                text("""
                    SELECT birim_id
                    FROM dbo.Birim
                    WHERE birim_id = :id
                """),
                {"id": birim_id}
            ).first()

            if not birim:

                raise HTTPException(
                    status_code=400,
                    detail="Geçersiz birim seçimi."
                )

            roller = connection.execute(
                text("""
                    SELECT rol_id, rol_adi
                    FROM dbo.Rol
                """)
            ).mappings().all()

            rol_sozlugu = {
                r["rol_id"]: r["rol_adi"]
                for r in roller
            }

            if any(
                r not in rol_sozlugu
                for r in rol_idleri
            ):

                raise HTTPException(
                    status_code=400,
                    detail="Geçersiz rol seçimi."
                )

            yeni_roller = [
                rol_sozlugu[r]
                for r in rol_idleri
            ]

            if kullanici_id == yonetici["kullanici_id"]:

                if aktif == 0:

                    raise HTTPException(
                        status_code=400,
                        detail="Kendi hesabınızı pasifleştiremezsiniz."
                    )

                if "Yönetici" not in yeni_roller:

                    raise HTTPException(
                        status_code=400,
                        detail="Kendi yönetici rolünüzü kaldıramazsınız."
                    )

            if aktif == 0 or "Yönetici" not in yeni_roller:

                diger_yoneticiler = connection.execute(
                    text("""
                        SELECT COUNT(DISTINCT k.kullanici_id)
                        FROM dbo.Kullanici k
                        INNER JOIN dbo.KullaniciRol kr
                            ON k.kullanici_id = kr.kullanici_id
                        INNER JOIN dbo.Rol r
                            ON kr.rol_id = r.rol_id
                        WHERE k.aktif = 1
                          AND r.rol_adi = N'Yönetici'
                          AND k.kullanici_id <> :id
                    """),
                    {"id": kullanici_id}
                ).scalar_one()

                if diger_yoneticiler == 0:

                    raise HTTPException(
                        status_code=400,
                        detail="Sistemde en az bir aktif yönetici bulunmalıdır."
                    )

            if aktif == 0 or "Teknik Destek" not in yeni_roller:

                aktif_atama = connection.execute(
                    text("""
                        SELECT COUNT(*)
                        FROM dbo.ArizaAtama
                        WHERE teknisyen_kullanici_id = :id
                          AND bitis_tarihi IS NULL
                    """),
                    {"id": kullanici_id}
                ).scalar_one()

                if aktif_atama > 0:

                    raise HTTPException(
                        status_code=400,
                        detail="Kullanıcının devam eden arıza atamaları bulunmaktadır."
                    )

            connection.execute(
                text("""
                    UPDATE dbo.Kullanici
                    SET
                        ad_soyad = :ad_soyad,
                        eposta = :eposta,
                        birim_id = :birim_id,
                        aktif = :aktif,
oturum_surumu = oturum_surumu +
    CASE
        WHEN aktif <> :aktif THEN 1
        ELSE 0
    END
                    WHERE kullanici_id = :id
                """),
                {
                    "ad_soyad": ad_soyad,
                    "eposta": eposta,
                    "birim_id": birim_id,
                    "aktif": aktif,
                    "id": kullanici_id
                }
            )

            mevcut_roller = set(
                connection.execute(
                    text("""
                        SELECT rol_id
                        FROM dbo.KullaniciRol
                        WHERE kullanici_id = :id
                    """),
                    {"id": kullanici_id}
                ).scalars().all()
            )

            silinecek_roller = mevcut_roller - set(rol_idleri)

            eklenecek_roller = set(rol_idleri) - mevcut_roller

            for rol_id in silinecek_roller:

                connection.execute(
                    text("""
                        DELETE FROM dbo.KullaniciRol
                        WHERE kullanici_id = :id
                          AND rol_id = :rol_id
                    """),
                    {
                        "id": kullanici_id,
                        "rol_id": rol_id
                    }
                )

            for rol_id in eklenecek_roller:

                connection.execute(
                    text("""
                        INSERT INTO dbo.KullaniciRol (
                            kullanici_id,
                            rol_id,
                            atanma_tarihi
                        )
                        VALUES (
                            :id,
                            :rol_id,
                            SYSUTCDATETIME()
                        )
                    """),
                    {
                        "id": kullanici_id,
                        "rol_id": rol_id
                    }
                )

        return {
            "mesaj": "Kullanıcı başarıyla güncellendi.",
            "kullanici_id": kullanici_id
        }

    except IntegrityError:

        raise HTTPException(
            status_code=409,
            detail="Kullanıcı bilgileri veritabanı kurallarına uymuyor."
        )

    except SQLAlchemyError:

        raise HTTPException(
            status_code=500,
            detail="Kullanıcı güncellenemedi."
        )



@app.put("/api/kullanicilar/{kullanici_id}/sifre")
def kullanici_sifre_sifirla(
    kullanici_id: int,
    request: Request,
    yeni_sifre: str = Form(...),
    csrf: str = Form(...)
):

    from auth import password_hash
    from sqlalchemy.exc import SQLAlchemyError

    yetki_kontrol(request, "Yönetici")

    oturum_csrf = request.session.get("csrf")

    if not oturum_csrf or not secrets.compare_digest(
        csrf.encode("utf-8"),
        oturum_csrf.encode("utf-8")
    ):

        raise HTTPException(
            status_code=403,
            detail="Geçersiz form isteği."
        )

    if not 12 <= len(yeni_sifre) <= 128:

        raise HTTPException(
            status_code=400,
            detail="Yeni şifre 12-128 karakter arasında olmalıdır."
        )

    yeni_hash = password_hash.hash(yeni_sifre)

    try:

        with engine.begin() as connection:

            sonuc = connection.execute(
                text("""
                    UPDATE dbo.Kullanici
                   SET
                     sifre_hash = :sifre_hash,
                      oturum_surumu = oturum_surumu + 1

                    OUTPUT INSERTED.kullanici_id

                    WHERE kullanici_id = :id
                """),
                {
                    "sifre_hash": yeni_hash,
                    "id": kullanici_id
                }
            ).scalar_one_or_none()

            if sonuc is None:

                raise HTTPException(
                    status_code=404,
                    detail="Kullanıcı bulunamadı."
                )

        return {
            "mesaj": "Kullanıcı şifresi başarıyla sıfırlandı.",
            "kullanici_id": kullanici_id
        }

    except SQLAlchemyError:

        raise HTTPException(
            status_code=500,
            detail="Şifre sıfırlama işlemi başarısız."
        )



@app.get("/api/raporlar")
def raporlari_getir(request: Request):

    yetki_kontrol(request, "Yönetici")

    sorgular = {

        "ariza_durum": """
            SELECT *
            FROM dbo.vw_RaporArizaDurum
            ORDER BY durum_id
        """,

        "ariza_kategori": """
            SELECT *
            FROM dbo.vw_RaporArizaKategori
            ORDER BY ariza_sayisi DESC
        """,

        "aylik_ariza": """
            SELECT *
            FROM dbo.vw_RaporAylikAriza
            ORDER BY yil, ay
        """,

        "envanter_tur": """
            SELECT *
            FROM dbo.vw_RaporEnvanterTur
            ORDER BY cihaz_sayisi DESC
        """,

        "teknisyen_performans": """
            SELECT *
            FROM dbo.vw_RaporTeknisyenPerformans
            ORDER BY toplam_gorev DESC
        """,

        "envanter_maliyet": """
            SELECT *
            FROM dbo.vw_RaporEnvanterMaliyet
            ORDER BY toplam_maliyet DESC
        """,

        "bakim_tur": """
            SELECT *
            FROM dbo.vw_RaporBakimTur
            ORDER BY bakim_sayisi DESC
        """,

        "bina_ariza": """
            SELECT *
            FROM dbo.vw_RaporBinaAriza
            ORDER BY toplam_ariza DESC
        """
    }

    raporlar = {}

    with engine.connect() as connection:

        for anahtar, sorgu in sorgular.items():

            sonuc = connection.execute(
                text(sorgu)
            ).mappings().all()

            raporlar[anahtar] = [
                dict(satir) for satir in sonuc
            ]

    return raporlar

@app.get("/raporlar")
def raporlar_sayfasi(request: Request):

    yetki_kontrol(request, "Yönetici")

    return templates.TemplateResponse(
        request=request,
        name="raporlar.html"
    )