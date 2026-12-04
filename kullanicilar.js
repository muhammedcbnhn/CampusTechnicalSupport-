
let kullanicilar = [];

const $ = id => document.getElementById(id);


function guvenliMetin(deger) {

    const element = document.createElement("div");

    element.textContent = deger ?? "-";

    return element.innerHTML;
}


function tarihFormatla(tarih) {

    if (!tarih) return "Henüz giriş yapmadı";

    const zaman = /Z$|[+-]\d{2}:\d{2}$/.test(tarih)
        ? tarih
        : tarih + "Z";

    return new Date(zaman).toLocaleString("tr-TR");
}


function rolleriAyir(roller) {

    return (roller || "")
        .split(",")
        .map(r => r.trim())
        .filter(Boolean);
}


async function kullanicilariYukle() {

    try {

        const [kayitResponse, istatistikResponse] =
            await Promise.all([

                fetch("/api/kullanicilar"),

                fetch("/api/kullanici-istatistik")
            ]);

        if (
            kayitResponse.status === 401 ||
            istatistikResponse.status === 401
        ) {

            window.location.href = "/login";
            return;
        }

        if (
            !kayitResponse.ok ||
            !istatistikResponse.ok
        ) {

            throw new Error("Kullanıcı bilgileri alınamadı.");
        }

        kullanicilar = await kayitResponse.json();

        const istatistik =
            await istatistikResponse.json();

        istatistikleriGuncelle(istatistik);

        filtreleriDoldur();

        kullanicilariFiltrele();

    } catch (error) {

        console.error(error);

        kullanicilar = [];

        $("kullaniciKayitSayisi").textContent =
            "Bağlantı hatası";

        $("kullaniciTablosu").innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    Kullanıcı kayıtları yüklenemedi.
                </td>
            </tr>
        `;

        [
            "toplam_kullanici",
            "aktif_kullanici",
            "pasif_kullanici",
            "teknisyen_sayisi",
            "yonetici_sayisi"
        ].forEach(id => $(id).textContent = "--");
    }
}


function istatistikleriGuncelle(data) {

    $("toplam_kullanici").textContent =
        data.toplam_kullanici;

    $("aktif_kullanici").textContent =
        data.aktif_kullanici;

    $("pasif_kullanici").textContent =
        data.pasif_kullanici;

    $("teknisyen_sayisi").textContent =
        data.teknisyen_sayisi;

    $("yonetici_sayisi").textContent =
        data.yonetici_sayisi;
}


function secenekEkle(select, deger) {

    const option = document.createElement("option");

    option.value = deger;
    option.textContent = deger;

    select.appendChild(option);
}


function filtreleriDoldur() {

    const roller = [...new Set(
        kullanicilar.flatMap(
            k => rolleriAyir(k.roller)
        )
    )];

    const birimler = [...new Set(
        kullanicilar.map(k => k.birim_adi)
            .filter(Boolean)
    )];

    $("rolFiltre").innerHTML =
        '<option value="">Tüm Roller</option>';

    $("birimFiltre").innerHTML =
        '<option value="">Tüm Birimler</option>';

    roller.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(r => secenekEkle(
            $("rolFiltre"), r
        ));

    birimler.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(b => secenekEkle(
            $("birimFiltre"), b
        ));
}


function rolSinifi(rol) {

    switch (rol) {

        case "Yönetici":
            return "rol-yonetici";

        case "Teknik Destek":
            return "rol-teknik";

        default:
            return "rol-personel";
    }
}


function rolleriGoster(roller) {

    const liste = rolleriAyir(roller);

    if (liste.length === 0) {

        return '<span class="rol-etiket rol-personel">Rol Yok</span>';
    }

    return liste.map(r => `
        <span class="rol-etiket ${rolSinifi(r)}">
            ${guvenliMetin(r)}
        </span>
    `).join("");
}


function tabloyuOlustur(kayitlar) {

    const tablo = $("kullaniciTablosu");

    $("kullaniciKayitSayisi").textContent =
        `${kayitlar.length} kayıt`;

    if (kayitlar.length === 0) {

        tablo.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    Aramanıza uygun kullanıcı bulunamadı.
                </td>
            </tr>
        `;

        return;
    }

    tablo.innerHTML = kayitlar.map(k => `
        <tr>

            <td>
                <strong>#${Number(k.kullanici_id)}</strong>
            </td>

            <td>
                <div class="kullanici-hucre">

                    <div class="kullanici-avatar">
                        ${guvenliMetin(
                            (k.ad_soyad || "?")
                                .charAt(0)
                                .toLocaleUpperCase("tr-TR")
                        )}
                    </div>

                    <strong>
                        ${guvenliMetin(k.ad_soyad)}
                    </strong>

                </div>
            </td>

            <td>${guvenliMetin(k.eposta)}</td>

            <td>${guvenliMetin(k.birim_adi)}</td>

            <td>
                <div class="kullanici-roller">
                    ${rolleriGoster(k.roller)}
                </div>
            </td>

            <td>
                <span class="status-badge ${
                    k.aktif
                        ? "status-cozuldu"
                        : "status-kapatildi"
                }">
                    ${k.aktif ? "Aktif" : "Pasif"}
                </span>
            </td>

            <td>
                ${tarihFormatla(k.son_giris_tarihi)}
            </td>

            <td>
                <button type="button" class="btn-detail"
                   data-id="${Number(k.kullanici_id)}">
                  Detay
                </button>
            </td>

        </tr>
    `).join("");
}


function kullanicilariFiltrele() {

    const arama = $("kullaniciArama").value
        .trim()
        .toLocaleLowerCase("tr-TR");

    const rol = $("rolFiltre").value;

    const birim = $("birimFiltre").value;

    const durum = $("kullaniciDurumFiltre").value;

    const filtrelenen = kullanicilar.filter(k => {

        const metin = [
            k.kullanici_id,
            k.ad_soyad,
            k.eposta,
            k.birim_adi,
            k.roller
        ].join(" ").toLocaleLowerCase("tr-TR");

        return metin.includes(arama)

            && (!rol || rolleriAyir(k.roller).includes(rol))

            && (!birim || k.birim_adi === birim)

            && (
                !durum ||
                (durum === "1" && k.aktif) ||
                (durum === "0" && !k.aktif)
            );
    });

    tabloyuOlustur(filtrelenen);
}


document.addEventListener("DOMContentLoaded", () => {

    $("kullaniciArama").addEventListener(
        "input", kullanicilariFiltrele
    );

    $("rolFiltre").addEventListener(
        "change", kullanicilariFiltrele
    );

    $("birimFiltre").addEventListener(
        "change", kullanicilariFiltrele
    );

    $("kullaniciDurumFiltre").addEventListener(
        "change", kullanicilariFiltrele
    );

    $("kullaniciFiltreTemizle").addEventListener(
        "click", () => {

            $("kullaniciArama").value = "";

            $("rolFiltre").value = "";

            $("birimFiltre").value = "";

            $("kullaniciDurumFiltre").value = "";

            kullanicilariFiltrele();
        }
    );

    kullanicilariYukle();
});



let seciliKullanici = null;
let sonKullaniciButonu = null;


function detayYaz(id, deger) {

    $(id).textContent = deger ?? "-";
}


function kullaniciDetayAc(kullaniciId) {

    const k = kullanicilar.find(
        kayit =>
            Number(kayit.kullanici_id) === Number(kullaniciId)
    );

    if (!k) {

        alert("Kullanıcı bulunamadı.");
        return;
    }

    seciliKullanici = k;

    detayYaz(
        "kullaniciModalBaslik",
        `Kullanıcı Detayı — #${k.kullanici_id}`
    );

    detayYaz(
        "detayKullaniciAvatar",
        (k.ad_soyad || "?")
            .charAt(0)
            .toLocaleUpperCase("tr-TR")
    );

    detayYaz("detayKullaniciAd", k.ad_soyad);

    detayYaz("detayKullaniciEposta", k.eposta);

    detayYaz(
        "detayKullaniciId",
        `#${k.kullanici_id}`
    );

    detayYaz("detayAdSoyad", k.ad_soyad);

    detayYaz("detayEposta", k.eposta);

    detayYaz("detayBirim", k.birim_adi);

    detayYaz(
        "detayKullaniciDurum",
        k.aktif ? "Aktif" : "Pasif"
    );

    $("detayKullaniciDurum").style.color =
        k.aktif ? "#16a34a" : "#dc2626";

    detayYaz(
        "detayKayitTarihi",
        k.kayit_tarihi
            ? tarihFormatla(k.kayit_tarihi)
            : "-"
    );

    detayYaz(
        "detaySonGiris",
        tarihFormatla(k.son_giris_tarihi)
    );

    $("detayKullaniciRoller").innerHTML =
        rolleriGoster(k.roller);

    $("kullaniciModal").hidden = false;

    document.body.style.overflow = "hidden";

    $("kullaniciModal").querySelector(".modal-body")
        .scrollTop = 0;

    $("kullaniciModalKapat").focus();
}


function kullaniciDetayKapat() {

    $("kullaniciModal").hidden = true;

    document.body.style.overflow = "";

    if (
        sonKullaniciButonu &&
        sonKullaniciButonu.isConnected
    ) {

        sonKullaniciButonu.focus();
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("kullaniciTablosu").addEventListener(
        "click", event => {

            const buton =
                event.target.closest(".btn-detail");

            if (buton) {

                sonKullaniciButonu = buton;

                kullaniciDetayAc(buton.dataset.id);
            }
        }
    );

    $("kullaniciModalKapat").addEventListener(
        "click", kullaniciDetayKapat
    );

    $("kullaniciModalAltKapat").addEventListener(
        "click", kullaniciDetayKapat
    );

    $("kullaniciModal").addEventListener(
        "click", event => {

            if (event.target.id === "kullaniciModal") {

                kullaniciDetayKapat();
            }
        }
    );

    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            !$("kullaniciModal").hidden
        ) {

            kullaniciDetayKapat();
        }
    });
});



let kullaniciKaydediliyor = false;
let kullaniciFormIstekNo = 0;


function kullaniciFormMesajGoster(mesaj) {

    const alan = $("kullaniciFormMesaj");

    alan.textContent = mesaj;
    alan.className = "form-error";
    alan.hidden = false;
}


function rolAciklamasi(rol) {

    switch (rol) {

        case "Personel":
            return "Arıza bildirimi oluşturabilir.";

        case "Teknik Destek":
            return "Arıza, ağ ve bakım işlemlerine erişebilir.";

        case "Yönetici":
            return "Sistem yönetimi ve kullanıcı yetkilerine erişebilir.";

        default:
            return "";
    }
}


function rolSecenekleriniOlustur(roller) {

    $("kullaniciRolSecenekleri").innerHTML =
        roller.map(r => `

            <label class="rol-secenek">

                <input type="checkbox"
                       name="rol_idleri"
                       value="${Number(r.rol_id)}">

                <div class="rol-secenek-bilgi">

                    <span class="rol-etiket ${rolSinifi(r.rol_adi)}">
                        ${guvenliMetin(r.rol_adi)}
                    </span>

                    <span class="rol-secenek-aciklama">
                        ${guvenliMetin(rolAciklamasi(r.rol_adi))}
                    </span>

                </div>

            </label>

        `).join("");
}


async function yeniKullaniciAc() {

    const istekNo = ++kullaniciFormIstekNo;

    $("yeniKullaniciForm").reset();

    $("kullaniciFormMesaj").hidden = true;

    $("yeniKullaniciModal").hidden = false;

    $("kullaniciKaydet").disabled = true;

    document.body.style.overflow = "hidden";

    $("kullaniciBirim").innerHTML =
        '<option value="">Birim seçiniz</option>';

    $("kullaniciRolSecenekleri").textContent =
        "Roller yükleniyor...";

    try {

        const response = await fetch(
            "/api/kullanici-form-verileri"
        );

        if (response.status === 401) {

            window.location.href = "/login";
            return;
        }

        if (!response.ok) {

            throw new Error("Form bilgileri alınamadı.");
        }

        const data = await response.json();

        if (istekNo !== kullaniciFormIstekNo) return;

        data.birimler.forEach(b => {

            const option = document.createElement("option");

            option.value = b.birim_id;
            option.textContent = b.birim_adi;

            $("kullaniciBirim").appendChild(option);
        });

        rolSecenekleriniOlustur(data.roller);

        $("kullaniciKaydet").disabled = false;

        $("kullaniciAdSoyad").focus();

    } catch (error) {

        if (istekNo === kullaniciFormIstekNo) {

            kullaniciFormMesajGoster(error.message);
        }
    }
}


function yeniKullaniciKapat() {

    if (kullaniciKaydediliyor) return;

    kullaniciFormIstekNo++;

    $("yeniKullaniciModal").hidden = true;

    $("yeniKullaniciForm").reset();

    document.body.style.overflow = "";

    $("yeniKullaniciBtn").focus();
}


async function yeniKullaniciKaydet(event) {

    event.preventDefault();

    if (kullaniciKaydediliyor) return;

    const buton = $("kullaniciKaydet");

    if (buton.disabled) return;

    $("kullaniciFormMesaj").hidden = true;

    const sifre = $("kullaniciSifre").value;

    const sifreTekrar = $("kullaniciSifreTekrar").value;

    if (sifre !== sifreTekrar) {

        kullaniciFormMesajGoster(
            "Girilen şifreler eşleşmiyor."
        );

        return;
    }

    if (sifre.length < 12) {

        kullaniciFormMesajGoster(
            "Şifre en az 12 karakter olmalıdır."
        );

        return;
    }

    const formData = new FormData(event.target);

    if (formData.getAll("rol_idleri").length === 0) {

        kullaniciFormMesajGoster(
            "En az bir kullanıcı rolü seçiniz."
        );

        return;
    }

    kullaniciKaydediliyor = true;

    buton.disabled = true;

    buton.textContent = "Kaydediliyor...";

    try {

        const response = await fetch(
            "/api/kullanicilar",
            {
                method: "POST",
                body: formData
            }
        );

        if (response.status === 401) {

            window.location.href = "/login";
            return;
        }

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                typeof data.detail === "string"
                    ? data.detail
                    : "Kullanıcı bilgilerini kontrol ediniz."
            );
        }

        $("kullaniciArama").value = "";
        $("kullaniciDurumFiltre").value = "";

        event.target.reset();

        await kullanicilariYukle();

        kullaniciKaydediliyor = false;

        yeniKullaniciKapat();

        alert(
            `Kullanıcı başarıyla oluşturuldu. ID: ${data.kullanici_id}`
        );

    } catch (error) {

        kullaniciFormMesajGoster(error.message);

    } finally {

        kullaniciKaydediliyor = false;

        buton.disabled = false;

        buton.textContent = "Kullanıcıyı Kaydet";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("yeniKullaniciBtn").addEventListener(
        "click", yeniKullaniciAc
    );

    $("yeniKullaniciKapat").addEventListener(
        "click", yeniKullaniciKapat
    );

    $("yeniKullaniciVazgec").addEventListener(
        "click", yeniKullaniciKapat
    );

    $("yeniKullaniciForm").addEventListener(
        "submit", yeniKullaniciKaydet
    );

    $("yeniKullaniciModal").addEventListener(
        "click", event => {

            if (event.target.id === "yeniKullaniciModal") {

                yeniKullaniciKapat();
            }
        }
    );

    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            !$("yeniKullaniciModal").hidden
        ) {

            yeniKullaniciKapat();
        }
    });
});


let kullaniciGuncelleniyor = false;
let kullaniciDuzenleIstekNo = 0;


function kullaniciDuzenleMesajGoster(mesaj) {

    const alan = $("kullaniciDuzenleMesaj");

    alan.textContent = mesaj;
    alan.className = "form-error";
    alan.hidden = false;
}


async function kullaniciDuzenleAc() {

    if (!seciliKullanici) return;

    const k = seciliKullanici;

    const istekNo = ++kullaniciDuzenleIstekNo;

    $("kullaniciDuzenleForm").reset();

    $("kullaniciDuzenleMesaj").hidden = true;

    $("kullaniciDuzenleKaydet").disabled = true;

    $("kullaniciModal").hidden = true;

    $("kullaniciDuzenleModal").hidden = false;

    $("kullaniciDuzenleBaslik").textContent =
        `Kullanıcıyı Düzenle — ${k.ad_soyad}`;

    $("duzenleKullaniciId").value = k.kullanici_id;

    $("duzenleAdSoyad").value = k.ad_soyad;

    $("duzenleEposta").value = k.eposta;

    $("duzenleKullaniciDurum").value =
        k.aktif ? "1" : "0";

    $("duzenleBirim").innerHTML =
        '<option value="">Birim seçiniz</option>';

    $("duzenleRolSecenekleri").textContent =
        "Roller yükleniyor...";

    try {

        const response = await fetch(
            "/api/kullanici-form-verileri"
        );

        if (response.status === 401) {

            window.location.href = "/login";
            return;
        }

        if (!response.ok) {

            throw new Error("Form bilgileri alınamadı.");
        }

        const data = await response.json();

        if (istekNo !== kullaniciDuzenleIstekNo) return;

        data.birimler.forEach(b => {

            const option = document.createElement("option");

            option.value = b.birim_id;
            option.textContent = b.birim_adi;

            $("duzenleBirim").appendChild(option);
        });

        $("duzenleBirim").value = k.birim_id;

        const mevcutRoller = rolleriAyir(k.roller);

        $("duzenleRolSecenekleri").innerHTML =
            data.roller.map(r => `

                <label class="rol-secenek">

                    <input type="checkbox"
                           name="rol_idleri"
                           value="${Number(r.rol_id)}"
                           ${mevcutRoller.includes(r.rol_adi)
                               ? "checked" : ""}>

                    <div class="rol-secenek-bilgi">

                        <span class="rol-etiket ${rolSinifi(r.rol_adi)}">
                            ${guvenliMetin(r.rol_adi)}
                        </span>

                        <span class="rol-secenek-aciklama">
                            ${guvenliMetin(rolAciklamasi(r.rol_adi))}
                        </span>

                    </div>

                </label>

            `).join("");

        $("kullaniciDuzenleKaydet").disabled = false;

        $("duzenleAdSoyad").focus();

    } catch (error) {

        if (istekNo === kullaniciDuzenleIstekNo) {

            kullaniciDuzenleMesajGoster(error.message);
        }
    }
}


function kullaniciDuzenleKapat() {

    if (kullaniciGuncelleniyor) return;

    kullaniciDuzenleIstekNo++;

    $("kullaniciDuzenleModal").hidden = true;

    $("kullaniciModal").hidden = false;

    $("kullaniciDuzenleBtn").focus();
}


async function kullaniciDuzenleKaydet(event) {

    event.preventDefault();

    if (kullaniciGuncelleniyor) return;

    const buton = $("kullaniciDuzenleKaydet");

    if (buton.disabled) return;

    const kullaniciId = $("duzenleKullaniciId").value;

    const formData = new FormData(event.target);

    $("kullaniciDuzenleMesaj").hidden = true;

    if (formData.getAll("rol_idleri").length === 0) {

        kullaniciDuzenleMesajGoster(
            "En az bir kullanıcı rolü seçiniz."
        );

        return;
    }

    if (formData.get("aktif") === "0" &&
        seciliKullanici.aktif) {

        const onay = confirm(
            "Bu kullanıcı pasifleştirilecektir.\n" +
            "Kullanıcı sisteme erişemeyecektir.\n\n" +
            "Devam etmek istiyor musunuz?"
        );

        if (!onay) return;
    }

    kullaniciGuncelleniyor = true;

    buton.disabled = true;
    buton.textContent = "Kaydediliyor...";

    try {

        const response = await fetch(
            `/api/kullanicilar/${kullaniciId}`,
            {
                method: "PUT",
                body: formData
            }
        );

        if (response.status === 401) {

            window.location.href = "/login";
            return;
        }

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                typeof data.detail === "string"
                    ? data.detail
                    : "Kullanıcı bilgilerini kontrol ediniz."
            );
        }

        $("kullaniciDuzenleModal").hidden = true;

        document.body.style.overflow = "";

        $("kullaniciArama").value = "";

        $("kullaniciDurumFiltre").value = "";

        await kullanicilariYukle();

        if (kullanicilar.length > 0) {

            kullaniciDetayAc(kullaniciId);
        }

        alert("Kullanıcı bilgileri başarıyla güncellendi.");

    } catch (error) {

        kullaniciDuzenleMesajGoster(error.message);

    } finally {

        kullaniciGuncelleniyor = false;

        buton.disabled = false;

        buton.textContent = "Değişiklikleri Kaydet";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("kullaniciDuzenleBtn").addEventListener(
        "click", kullaniciDuzenleAc
    );

    $("kullaniciDuzenleKapat").addEventListener(
        "click", kullaniciDuzenleKapat
    );

    $("kullaniciDuzenleVazgec").addEventListener(
        "click", kullaniciDuzenleKapat
    );

    $("kullaniciDuzenleForm").addEventListener(
        "submit", kullaniciDuzenleKaydet
    );

    $("kullaniciDuzenleModal").addEventListener(
        "click", event => {

            if (event.target.id === "kullaniciDuzenleModal") {

                kullaniciDuzenleKapat();
            }
        }
    );

    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            !$("kullaniciDuzenleModal").hidden
        ) {

            kullaniciDuzenleKapat();
        }
    });
});


let sifreGuncelleniyor = false;


function sifreFormMesajGoster(mesaj) {

    const alan = $("sifreFormMesaj");

    alan.textContent = mesaj;
    alan.className = "form-error";
    alan.hidden = false;
}


function sifreSifirlaAc() {

    if (!seciliKullanici) return;

    const k = seciliKullanici;

    $("sifreSifirlaForm").reset();

    $("sifreFormMesaj").hidden = true;

    $("yeniSifre").type = "password";
    $("yeniSifreTekrar").type = "password";

    $("sifreKullaniciId").value = k.kullanici_id;

    $("sifreKullaniciAvatar").textContent =
        (k.ad_soyad || "?")
            .charAt(0)
            .toLocaleUpperCase("tr-TR");

    $("sifreKullaniciAd").textContent =
        k.ad_soyad;

    $("sifreKullaniciEposta").textContent =
        k.eposta;

    $("kullaniciModal").hidden = true;

    $("sifreSifirlaModal").hidden = false;

    $("sifreKaydet").disabled = false;

    $("yeniSifre").focus();
}


function sifreSifirlaKapat() {

    if (sifreGuncelleniyor) return;

    $("sifreSifirlaForm").reset();

    $("yeniSifre").type = "password";
    $("yeniSifreTekrar").type = "password";

    $("sifreSifirlaModal").hidden = true;

    $("kullaniciModal").hidden = false;

    $("sifreSifirlaBtn").focus();
}


function sifreGosterGizle() {

    const tur = $("yeniSifreGoster").checked
        ? "text"
        : "password";

    $("yeniSifre").type = tur;

    $("yeniSifreTekrar").type = tur;
}


async function sifreSifirlaKaydet(event) {

    event.preventDefault();

    if (sifreGuncelleniyor) return;

    const buton = $("sifreKaydet");

    if (buton.disabled) return;

    $("sifreFormMesaj").hidden = true;

    const sifre = $("yeniSifre").value;

    const tekrar = $("yeniSifreTekrar").value;

    if (sifre.length < 12 || sifre.length > 128) {

        sifreFormMesajGoster(
            "Şifre 12-128 karakter arasında olmalıdır."
        );

        return;
    }

    if (sifre !== tekrar) {

        sifreFormMesajGoster(
            "Girilen şifreler eşleşmiyor."
        );

        return;
    }

    const onay = confirm(
        `${seciliKullanici.ad_soyad} kullanıcısının şifresi değiştirilecektir.\n\n` +
        "Devam etmek istiyor musunuz?"
    );

    if (!onay) return;

    const kullaniciId = $("sifreKullaniciId").value;

    const formData = new FormData(event.target);

    sifreGuncelleniyor = true;

    buton.disabled = true;
    buton.textContent = "Güncelleniyor...";

    try {

        const response = await fetch(
            `/api/kullanicilar/${kullaniciId}/sifre`,
            {
                method: "PUT",
                body: formData
            }
        );

        if (response.status === 401) {

            window.location.href = "/login";
            return;
        }

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                typeof data.detail === "string"
                    ? data.detail
                    : "Şifre güncellenemedi."
            );
        }

        event.target.reset();

        sifreGuncelleniyor = false;

        sifreSifirlaKapat();

        alert("Kullanıcı şifresi başarıyla güncellendi.");

    } catch (error) {

        sifreFormMesajGoster(error.message);

    } finally {

        sifreGuncelleniyor = false;

        buton.disabled = false;

        buton.textContent = "Şifreyi Güncelle";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("sifreSifirlaBtn").addEventListener(
        "click", sifreSifirlaAc
    );

    $("sifreSifirlaKapat").addEventListener(
        "click", sifreSifirlaKapat
    );

    $("sifreSifirlaVazgec").addEventListener(
        "click", sifreSifirlaKapat
    );

    $("yeniSifreGoster").addEventListener(
        "change", sifreGosterGizle
    );

    $("sifreSifirlaForm").addEventListener(
        "submit", sifreSifirlaKaydet
    );

    $("sifreSifirlaModal").addEventListener(
        "click", event => {

            if (event.target.id === "sifreSifirlaModal") {

                sifreSifirlaKapat();
            }
        }
    );

    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            !$("sifreSifirlaModal").hidden
        ) {

            sifreSifirlaKapat();
        }
    });
});
