
let cihazlar = [];

const $ = id => document.getElementById(id);

function guvenliMetin(deger) {
    const element = document.createElement("div");
    element.textContent = deger ?? "-";
    return element.innerHTML;
}

function secenekEkle(select, deger) {
    const option = document.createElement("option");
    option.value = deger;
    option.textContent = deger;
    select.appendChild(option);
}

async function cihazlariYukle() {

    try {

        const response = await fetch("/api/envanter");

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok) {
            throw new Error("Cihaz kayıtları alınamadı.");
        }

        cihazlar = await response.json();

        istatistikleriGuncelle();
        filtreleriDoldur();
        cihazlariFiltrele();

    } catch (error) {

        console.error(error);

        $("cihazKayitSayisi").textContent = "Bağlantı hatası";

        $("cihazTablosu").innerHTML = `
            <tr>
                <td colspan="9" class="empty-state">
                    Cihaz kayıtları yüklenemedi.
                </td>
            </tr>`;

        ["toplam_cihaz", "aktif_cihaz", "bakimdaki_cihaz"]
            .forEach(id => $(id).textContent = "--");
    }
}

function istatistikleriGuncelle() {

    $("toplam_cihaz").textContent = cihazlar.length;

    $("aktif_cihaz").textContent = cihazlar.filter(
        c => c.durum === "Aktif"
    ).length;

    $("bakimdaki_cihaz").textContent = cihazlar.filter(
        c => c.durum === "Bakımda"
    ).length;
}

function filtreleriDoldur() {

    const turler = [...new Set(
        cihazlar.map(c => c.cihaz_turu).filter(Boolean)
    )];

    const konumlar = [...new Set(
        cihazlar.map(c => c.bina_adi).filter(Boolean)
    )];

    const durumlar = [...new Set(
        cihazlar.map(c => c.durum).filter(Boolean)
    )];

    $("turFiltre").innerHTML =
        '<option value="">Tüm Cihaz Türleri</option>';

    $("konumFiltre").innerHTML =
        '<option value="">Tüm Konumlar</option>';

    $("cihazDurumFiltre").innerHTML =
        '<option value="">Tüm Durumlar</option>';

    turler.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(t => secenekEkle($("turFiltre"), t));

    konumlar.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(k => secenekEkle($("konumFiltre"), k));

    durumlar.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(d => secenekEkle($("cihazDurumFiltre"), d));
}

function durumSinifi(durum) {

    switch (durum) {

        case "Aktif":
            return "status-cozuldu";

        case "Bakımda":
            return "status-islemde";

        case "Hurda":
            return "status-acik";

        default:
            return "status-kapatildi";
    }
}

function tabloyuOlustur(kayitlar) {

    const tablo = $("cihazTablosu");

    $("cihazKayitSayisi").textContent =
        `${kayitlar.length} kayıt`;

    if (kayitlar.length === 0) {

        tablo.innerHTML = `
            <tr>
                <td colspan="9" class="empty-state">
                    Aramanıza uygun cihaz bulunamadı.
                </td>
            </tr>`;

        return;
    }

    tablo.innerHTML = kayitlar.map(c => `
        <tr>

            <td>
                <strong>
                    ${guvenliMetin(c.envanter_kodu)}
                </strong>
            </td>

            <td>${guvenliMetin(c.cihaz_turu)}</td>

            <td>${guvenliMetin(c.marka)}</td>

            <td>${guvenliMetin(c.model)}</td>

            <td>${guvenliMetin(c.seri_no)}</td>

            <td>${guvenliMetin(c.bina_adi)}</td>

            <td>${guvenliMetin(c.oda_no)}</td>

            <td>
                <span class="status-badge ${durumSinifi(c.durum)}">
                    ${guvenliMetin(c.durum)}
                </span>
            </td>

            <td>
               <button type="button"
        class="btn-detail"
        data-id="${Number(c.varlik_id)}">
    Detay
</button>
            </td>

        </tr>
    `).join("");
}

function cihazlariFiltrele() {

    const arama = $("cihazArama").value
        .trim().toLocaleLowerCase("tr-TR");

    const tur = $("turFiltre").value;

    const konum = $("konumFiltre").value;

    const durum = $("cihazDurumFiltre").value;

    const filtrelenen = cihazlar.filter(c => {

        const metin = [
            c.envanter_kodu,
            c.cihaz_turu,
            c.marka,
            c.model,
            c.seri_no,
            c.kampus_adi,
            c.bina_adi,
            c.oda_no
        ].join(" ").toLocaleLowerCase("tr-TR");

        return metin.includes(arama)
            && (!tur || c.cihaz_turu === tur)
            && (!konum || c.bina_adi === konum)
            && (!durum || c.durum === durum);
    });

    tabloyuOlustur(filtrelenen);
}

document.addEventListener("DOMContentLoaded", () => {

    $("cihazArama").addEventListener(
        "input", cihazlariFiltrele
    );

    $("turFiltre").addEventListener(
        "change", cihazlariFiltrele
    );

    $("konumFiltre").addEventListener(
        "change", cihazlariFiltrele
    );

    $("cihazDurumFiltre").addEventListener(
        "change", cihazlariFiltrele
    );

    $("cihazFiltreTemizle").addEventListener("click", () => {

        $("cihazArama").value = "";
        $("turFiltre").value = "";
        $("konumFiltre").value = "";
        $("cihazDurumFiltre").value = "";

        cihazlariFiltrele();
    });

    cihazlariYukle();
});



let seciliCihaz = null;
let cihazDetayIstekNo = 0;
let sonCihazButonu = null;

function detayYaz(id, deger) {
    $(id).textContent = deger ?? "-";
}

function tarihFormatla(tarih) {

    if (!tarih) return "-";

    return new Date(tarih).toLocaleDateString("tr-TR");
}

function paraFormatla(deger) {

    if (deger === null || deger === undefined) {
        return "Belirtilmemiş";
    }

    return Number(deger).toLocaleString("tr-TR", {
        style: "currency",
        currency: "TRY"
    });
}

async function cihazDetayAc(varlikId) {

    const istekNo = ++cihazDetayIstekNo;

    try {

        const response = await fetch(
            `/api/envanter/${varlikId}`
        );

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok) {
            throw new Error("Cihaz detayları alınamadı.");
        }

        const data = await response.json();

        if (istekNo !== cihazDetayIstekNo) return;

        const c = data.cihaz;

        seciliCihaz = c;

        detayYaz(
            "cihazModalBaslik",
            `Cihaz Detayı — ${c.envanter_kodu}`
        );

        detayYaz(
            "cihazDetayBaslik",
            [c.marka, c.model].filter(Boolean).join(" ")
        );

        detayYaz("detayEnvanterKodu", c.envanter_kodu);
        detayYaz("detayCihazTuru", c.cihaz_turu);
        detayYaz("detayMarka", c.marka);
        detayYaz("detayModel", c.model);
        detayYaz("detaySeriNo", c.seri_no);
        detayYaz("detayCihazDurum", c.durum);
        detayYaz("detayKampus", c.kampus_adi);
        detayYaz("detayBina", c.bina_adi);

        detayYaz(
            "detayOda",
            `${c.kat_no ?? "-"} / ${c.oda_no ?? "-"}`
        );

        detayYaz(
            "detaySatinAlma",
            tarihFormatla(c.satin_alma_tarihi)
        );

        detayYaz(
            "detayBedel",
            paraFormatla(c.satin_alma_bedeli)
        );

        detayYaz(
            "detayGaranti",
            c.garanti_ay == null
                ? "Belirtilmemiş"
                : `${c.garanti_ay} ay`
        );

        detayYaz(
            "detayEkAciklama",
            c.ek_aciklama || "Ek açıklama bulunmuyor."
        );

        agArayuzleriniGoster(data.ag_arayuzleri);

        arizaGecmisiniGoster(data.arizalar);

        bakimGecmisiniGoster(data.bakimlar);

        $("cihazModal").hidden = false;

        document.body.style.overflow = "hidden";

        $("cihazModal").querySelector(".modal-body")
            .scrollTop = 0;

        $("cihazModalKapat").focus();

    } catch (error) {

        console.error(error);

        if (istekNo === cihazDetayIstekNo) {
            alert("Cihaz detayları yüklenemedi.");
        }
    }
}


function agArayuzleriniGoster(kayitlar) {

    const alan = $("cihazAgListesi");

    if (kayitlar.length === 0) {
        alan.textContent = "Ağ arayüzü kaydı bulunmuyor.";
        return;
    }

    alan.innerHTML = kayitlar.map(a => `
        <div class="description-panel">

            <h4>${guvenliMetin(a.arayuz_adi)}</h4>

            <p>
                <strong>IP Adresi:</strong>
                ${guvenliMetin(a.ip_adresi)}
            </p>

            <p>
                <strong>MAC Adresi:</strong>
                ${guvenliMetin(a.mac_adresi)}
            </p>

        </div>
    `).join("");
}


function arizaGecmisiniGoster(kayitlar) {

    const alan = $("cihazArizaListesi");

    if (kayitlar.length === 0) {
        alan.textContent = "Bu cihaza ait arıza kaydı bulunmuyor.";
        return;
    }

    alan.innerHTML = kayitlar.map(a => `
        <div class="history-item">

            <div class="history-date">
                ${tarihFormatla(a.olusturma_tarihi)}
            </div>

            <div class="history-title">
                #${Number(a.talep_id)}
                — ${guvenliMetin(a.baslik)}
            </div>

            <div class="history-status">
                ${guvenliMetin(a.durum_adi)}
            </div>

            <div class="history-description">
                Öncelik: ${guvenliMetin(a.oncelik)}
            </div>

        </div>
    `).join("");
}


function bakimGecmisiniGoster(kayitlar) {

    const alan = $("cihazBakimListesi");

    if (kayitlar.length === 0) {
        alan.textContent = "Bu cihaza ait bakım kaydı bulunmuyor.";
        return;
    }

    alan.innerHTML = kayitlar.map(b => `
        <div class="history-item">

            <div class="history-date">
                ${tarihFormatla(b.bakim_tarihi)}
            </div>

            <div class="history-title">
                ${guvenliMetin(b.bakim_turu)}
            </div>

            <div class="history-status">
                Teknisyen: ${guvenliMetin(b.teknisyen)}
            </div>

            <div class="history-description">${guvenliMetin(b.aciklama)}</div>

        </div>
    `).join("");
}


function cihazDetayKapat() {

    cihazDetayIstekNo++;

    $("cihazModal").hidden = true;

    document.body.style.overflow = "";

    if (sonCihazButonu) {
        sonCihazButonu.focus();
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("cihazTablosu").addEventListener("click", event => {

        const buton = event.target.closest(".btn-detail");

        if (buton) {
            sonCihazButonu = buton;
            cihazDetayAc(buton.dataset.id);
        }
    });

    $("cihazModalKapat").addEventListener(
        "click", cihazDetayKapat
    );

    $("cihazModalAltKapat").addEventListener(
        "click", cihazDetayKapat
    );

    $("cihazModal").addEventListener("click", event => {

        if (event.target.id === "cihazModal") {
            cihazDetayKapat();
        }
    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !$("cihazModal").hidden) {

            cihazDetayKapat();
        }
    });
});




let cihazKaydediliyor = false;

function cihazFormMesajGoster(mesaj, basarili = false) {

    const alan = $("cihazFormMesaj");

    alan.textContent = mesaj;
    alan.className = basarili ? "form-success" : "form-error";
    alan.hidden = false;
}


function cihazFormSecenekEkle(select, deger, metin) {

    const option = document.createElement("option");

    option.value = deger;
    option.textContent = metin;

    select.appendChild(option);
}


async function yeniCihazAc() {

    $("yeniCihazForm").reset();
    $("cihazFormMesaj").hidden = true;
    $("yeniCihazModal").hidden = false;
    $("cihazKaydet").disabled = true;

    document.body.style.overflow = "hidden";

    const tur = $("cihazTuru");
    const konum = $("cihazKonum");

    tur.innerHTML =
        '<option value="">Cihaz türü seçiniz</option>';

    konum.innerHTML =
        '<option value="">Konum seçiniz</option>';

    try {

        const response = await fetch(
            "/api/cihaz-form-verileri"
        );

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok) {
            throw new Error("Form bilgileri alınamadı.");
        }

        const data = await response.json();

        data.turler.forEach(t => {

            cihazFormSecenekEkle(
                tur,
                t.varlik_turu_id,
                t.tur_adi
            );

        });

        data.konumlar.forEach(k => {

            cihazFormSecenekEkle(
                konum,
                k.konum_id,
                `${k.kampus_adi} / ${k.bina_adi} / ${k.oda_no}`
            );

        });

        $("cihazKaydet").disabled = false;
        $("envanterKodu").focus();

    } catch (error) {

        cihazFormMesajGoster(error.message);
    }
}


function yeniCihazKapat() {

    if (cihazKaydediliyor) return;

    $("yeniCihazModal").hidden = true;

    document.body.style.overflow = "";

    $("yeniCihazBtn").focus();
}


async function yeniCihazKaydet(event) {

    event.preventDefault();

    if (cihazKaydediliyor) return;

    const form = event.target;
    const buton = $("cihazKaydet");
    const formData = new FormData(form);

    if (buton.disabled) return;

    if (!formData.get("garanti_ay")) {
        formData.delete("garanti_ay");
    }

    cihazKaydediliyor = true;

    buton.disabled = true;
    buton.textContent = "Kaydediliyor...";

    $("cihazFormMesaj").hidden = true;

    try {

        const response = await fetch("/api/envanter", {
            method: "POST",
            body: formData
        });

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                typeof data.detail === "string"
                    ? data.detail
                    : "Cihaz bilgilerini kontrol ediniz."
            );
        }

        form.reset();

        $("cihazArama").value = "";

        await cihazlariYukle();

        alert(
            `Cihaz başarıyla kaydedildi. Cihaz ID: ${data.varlik_id}`
        );

        cihazKaydediliyor = false;

        yeniCihazKapat();

    } catch (error) {

        cihazFormMesajGoster(error.message);

    } finally {

        cihazKaydediliyor = false;
        buton.disabled = false;
        buton.textContent = "Cihazı Kaydet";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    if (!$("yeniCihazBtn")) return;

    $("yeniCihazBtn").addEventListener(
        "click", yeniCihazAc
    );

    $("yeniCihazKapat").addEventListener(
        "click", yeniCihazKapat
    );

    $("yeniCihazVazgec").addEventListener(
        "click", yeniCihazKapat
    );

    $("yeniCihazForm").addEventListener(
        "submit", yeniCihazKaydet
    );

    $("yeniCihazModal").addEventListener("click", event => {

        if (event.target.id === "yeniCihazModal") {
            yeniCihazKapat();
        }
    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !$("yeniCihazModal").hidden) {

            yeniCihazKapat();
        }
    });
});



let cihazGuncelleniyor = false;
let duzenlemeIstekNo = 0;

function duzenleMesajGoster(mesaj) {

    const alan = $("duzenleFormMesaj");

    alan.textContent = mesaj;
    alan.className = "form-error";
    alan.hidden = false;
}


async function cihazDuzenleAc() {

    if (!seciliCihaz) return;

    const c = seciliCihaz;
    const istekNo = ++duzenlemeIstekNo;

    $("cihazDuzenleForm").reset();
    $("duzenleFormMesaj").hidden = true;
    $("duzenleKaydet").disabled = true;

    $("cihazModal").hidden = true;
    $("cihazDuzenleModal").hidden = false;

    detayYaz(
        "duzenleModalBaslik",
        `Cihazı Düzenle — ${c.envanter_kodu}`
    );

    $("duzenleCihazId").value = c.varlik_id;
    $("duzenleEnvanterKodu").value = c.envanter_kodu;
    $("duzenleMarka").value = c.marka ?? "";
    $("duzenleModel").value = c.model ?? "";
    $("duzenleSeriNo").value = c.seri_no ?? "";
    $("duzenleDurum").value = c.durum;

    $("duzenleSatinAlma").value =
        c.satin_alma_tarihi
            ? c.satin_alma_tarihi.substring(0, 10)
            : "";

    $("duzenleBedel").value =
        c.satin_alma_bedeli ?? "";

    $("duzenleGaranti").value =
        c.garanti_ay ?? "";

    $("duzenleAciklama").value =
        c.ek_aciklama ?? "";

    const tur = $("duzenleCihazTuru");
    const konum = $("duzenleKonum");

    tur.innerHTML =
        '<option value="">Cihaz türü seçiniz</option>';

    konum.innerHTML =
        '<option value="">Konum seçiniz</option>';

    try {

        const response = await fetch(
            "/api/cihaz-form-verileri"
        );

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok) {
            throw new Error("Form bilgileri alınamadı.");
        }

        const data = await response.json();

        if (istekNo !== duzenlemeIstekNo) return;

        data.turler.forEach(t => {

            cihazFormSecenekEkle(
                tur,
                t.varlik_turu_id,
                t.tur_adi
            );
        });

        data.konumlar.forEach(k => {

            cihazFormSecenekEkle(
                konum,
                k.konum_id,
                `${k.kampus_adi} / ${k.bina_adi} / ${k.oda_no}`
            );
        });

        tur.value = c.varlik_turu_id;
        konum.value = c.konum_id;

        $("duzenleKaydet").disabled = false;

        $("duzenleEnvanterKodu").focus();

    } catch (error) {

        if (istekNo === duzenlemeIstekNo) {
            duzenleMesajGoster(error.message);
        }
    }
}


function cihazDuzenleKapat() {

    if (cihazGuncelleniyor) return;

    duzenlemeIstekNo++;

    $("cihazDuzenleModal").hidden = true;
    $("cihazModal").hidden = false;

    $("cihazDuzenleBtn").focus();
}


async function cihazDuzenleKaydet(event) {

    event.preventDefault();

    if (cihazGuncelleniyor) return;

    const buton = $("duzenleKaydet");

    if (buton.disabled) return;

    const varlikId = $("duzenleCihazId").value;

    const formData = new FormData(event.target);

    if (!formData.get("garanti_ay")) {
        formData.delete("garanti_ay");
    }

    cihazGuncelleniyor = true;

    buton.disabled = true;
    buton.textContent = "Kaydediliyor...";

    $("duzenleFormMesaj").hidden = true;

    try {

        const response = await fetch(
            `/api/envanter/${varlikId}`,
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
                    : "Cihaz bilgilerini kontrol ediniz."
            );
        }

        $("cihazDuzenleModal").hidden = true;

        document.body.style.overflow = "";

        await cihazlariYukle();

        await cihazDetayAc(varlikId);

        alert("Cihaz bilgileri başarıyla güncellendi.");

    } catch (error) {

        duzenleMesajGoster(error.message);

    } finally {

        cihazGuncelleniyor = false;

        buton.disabled = false;
        buton.textContent = "Değişiklikleri Kaydet";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    if (!$("cihazDuzenleBtn")) return;

    $("cihazDuzenleBtn").addEventListener(
        "click", cihazDuzenleAc
    );

    $("duzenleModalKapat").addEventListener(
        "click", cihazDuzenleKapat
    );

    $("duzenleVazgec").addEventListener(
        "click", cihazDuzenleKapat
    );

    $("cihazDuzenleForm").addEventListener(
        "submit", cihazDuzenleKaydet
    );

    $("cihazDuzenleModal").addEventListener(
        "click", event => {

            if (event.target.id === "cihazDuzenleModal") {
                cihazDuzenleKapat();
            }
        }
    );

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !$("cihazDuzenleModal").hidden) {

            cihazDuzenleKapat();
        }
    });
});
