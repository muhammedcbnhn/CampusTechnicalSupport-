
let arizalar = [];

const durumSiniflari = {
    "Açık": "status-acik",
    "Atandı": "status-atandi",
    "İşlemde": "status-islemde",
    "Beklemede": "status-beklemede",
    "Çözüldü": "status-cozuldu",
    "Kapatıldı": "status-kapatildi"
};

const oncelikSiniflari = {
    "Düşük": "priority-dusuk",
    "Orta": "priority-orta",
    "Yüksek": "priority-yuksek",
    "Kritik": "priority-kritik"
};

function guvenliMetin(deger) {
    const element = document.createElement("div");
    element.textContent = deger ?? "-";
    return element.innerHTML;
}

function tarihFormatla(tarih) {
    if (!tarih) return "-";

    return new Date(tarih).toLocaleDateString("tr-TR");
}

async function arizalariYukle() {
    try {
        const response = await fetch("/api/arizalar");

        if (!response.ok) {
            throw new Error("Arıza kayıtları alınamadı.");
        }

        arizalar = await response.json();

        istatistikleriGuncelle();
        filtrele();

    } catch (error) {
        console.error(error);

        document.getElementById("kayitSayisi")
            .textContent = "Bağlantı hatası";

        document.getElementById("arizaTablosu").innerHTML =
            `<tr>
                <td colspan="10" class="empty-state">
                    Arıza kayıtları yüklenemedi.
                </td>
            </tr>`;
    }
}

function istatistikleriGuncelle() {
    const tamamlanan = arizalar.filter(a =>
        ["Çözüldü", "Kapatıldı"].includes(a.durum_adi)
    ).length;

    document.getElementById("toplam_ariza")
        .textContent = arizalar.length;

    document.getElementById("tamamlanan_ariza")
        .textContent = tamamlanan;

    document.getElementById("devam_eden_ariza")
        .textContent = arizalar.length - tamamlanan;
}

function tabloyuOlustur(kayitlar) {
    const tablo = document.getElementById("arizaTablosu");

    document.getElementById("kayitSayisi")
        .textContent = `${kayitlar.length} kayıt`;

    if (kayitlar.length === 0) {
        tablo.innerHTML = `
            <tr>
                <td colspan="10" class="empty-state">
                    Aramanıza uygun kayıt bulunamadı.
                </td>
            </tr>`;

        return;
    }

    tablo.innerHTML = kayitlar.map(a => `
        <tr>
            <td>#${guvenliMetin(a.talep_id)}</td>

            <td>
                <strong>${guvenliMetin(a.baslik)}</strong>
            </td>

            <td>${guvenliMetin(a.bildiren_kullanici)}</td>

            <td>${guvenliMetin(a.envanter_kodu)}</td>

            <td>${guvenliMetin(a.kategori_adi)}</td>

            <td>
                <span class="priority-badge
                    ${oncelikSiniflari[a.oncelik] || ""}">
                    ${guvenliMetin(a.oncelik)}
                </span>
            </td>

            <td>
                <span class="status-badge
                    ${durumSiniflari[a.durum_adi] || ""}">
                    ${guvenliMetin(a.durum_adi)}
                </span>
            </td>

            <td>
                ${guvenliMetin(
                    a.sorumlu_teknisyen || "Atanmadı"
                )}
            </td>

            <td>${tarihFormatla(a.olusturma_tarihi)}</td>

            <td>
                <button class="btn-detail"
                    data-id="${Number(a.talep_id)}">
                    Detay
                </button>
            </td>
        </tr>
    `).join("");
}

function filtrele() {
    const arama = document.getElementById("arama")
        .value.trim().toLocaleLowerCase("tr-TR");

    const durum = document.getElementById("durumFiltre")
        .value;

    const oncelik = document.getElementById("oncelikFiltre")
        .value;

    const filtrelenen = arizalar.filter(a => {
        const metin = [
            a.talep_id,
            a.baslik,
            a.aciklama,
            a.bildiren_kullanici,
            a.envanter_kodu,
            a.marka,
            a.model,
            a.kategori_adi,
            a.sorumlu_teknisyen
        ].join(" ").toLocaleLowerCase("tr-TR");

        return metin.includes(arama)
            && (!durum || a.durum_adi === durum)
            && (!oncelik || a.oncelik === oncelik);
    });

    tabloyuOlustur(filtrelenen);
}

document.addEventListener("DOMContentLoaded", () => {

    document.getElementById("arama")
        .addEventListener("input", filtrele);

    document.getElementById("durumFiltre")
        .addEventListener("change", filtrele);

    document.getElementById("oncelikFiltre")
        .addEventListener("change", filtrele);

    document.getElementById("filtreTemizle")
        .addEventListener("click", () => {
            document.getElementById("arama").value = "";
            document.getElementById("durumFiltre").value = "";
            document.getElementById("oncelikFiltre").value = "";

            filtrele();
        });

    arizalariYukle();
});



let detayIstekNo = 0;
let sonDetayButonu = null;

function detayYaz(id, deger) {
    document.getElementById(id).textContent = deger ?? "-";
}

function detayTarihFormatla(tarih) {
    if (!tarih) return "-";

    return new Date(tarih).toLocaleString("tr-TR");
}

async function arizaDetayAc(talepId) {
    const istekNo = ++detayIstekNo;

    try {
        const response = await fetch(
            `/api/arizalar/${talepId}`
        );

        if (!response.ok) {
            throw new Error("Arıza detayı alınamadı.");
        }

        const data = await response.json();

        if (istekNo !== detayIstekNo) return;

        const a = data.ariza;

        detayYaz("modalBaslik", `Arıza Detayı #${a.talep_id}`);
        detayYaz("detayBaslik", a.baslik);
        detayYaz("detayBildiren", a.bildiren_kullanici);

        detayYaz("detayCihaz",
            [a.envanter_kodu, a.marka, a.model]
                .filter(Boolean).join(" - ") || "-"
        );

        detayYaz("detayKonum",
            [a.bina_adi, a.oda_no]
                .filter(Boolean).join(" / ") || "-"
        );

        detayYaz("detayKategori", a.kategori_adi);
        detayYaz("detayOncelik", a.oncelik);
        detayYaz("detayDurum", a.durum_adi);

        detayYaz("detayTeknisyen",
            a.sorumlu_teknisyen || "Atanmadı"
        );

        detayYaz("detayTarih",
            detayTarihFormatla(a.olusturma_tarihi)
        );

        detayYaz("detayKapanis",
            detayTarihFormatla(a.kapanis_tarihi)
        );

        detayYaz("detayAciklama", a.aciklama);

        hareketleriGoster(data.hareketler);
        await atamaPaneliniHazirla(a);
        durumPaneliniHazirla(a);

        document.getElementById("arizaModal")
            .hidden = false;

        document.body.style.overflow = "hidden";
        document.getElementById("modalKapat").focus();

    } catch (error) {
        console.error(error);

        if (istekNo === detayIstekNo) {
            alert("Arıza detayları yüklenemedi.");
        }
    }
}

function hareketleriGoster(hareketler) {
    const liste = document.getElementById("hareketListesi");

    if (hareketler.length === 0) {
        liste.textContent = "Henüz işlem geçmişi bulunmuyor.";
        return;
    }

    liste.innerHTML = hareketler.map(h => `
        <div class="history-item">

            <div class="history-date">
                ${guvenliMetin(
                    detayTarihFormatla(h.islem_tarihi)
                )}
            </div>

            <div class="history-title">
                ${guvenliMetin(h.islem_yapan)}
            </div>

            <div class="history-status">
                ${guvenliMetin(h.onceki_durum || "İlk kayıt")}
                →
                ${guvenliMetin(h.yeni_durum)}
            </div>

            <div class="history-description">
                ${guvenliMetin(h.aciklama)}
            </div>

        </div>
    `).join("");
}

function arizaDetayKapat() {
    detayIstekNo++;

    document.getElementById("arizaModal")
        .hidden = true;

    document.body.style.overflow = "";

    if (sonDetayButonu) {
        sonDetayButonu.focus();
    }
}

document.addEventListener("DOMContentLoaded", () => {

    document.getElementById("arizaTablosu")
        .addEventListener("click", event => {

            const buton = event.target.closest(".btn-detail");

            if (buton) {
                sonDetayButonu = buton;
                arizaDetayAc(buton.dataset.id);
            }
        });

    document.getElementById("modalKapat")
        .addEventListener("click", arizaDetayKapat);

    document.getElementById("modalAltKapat")
        .addEventListener("click", arizaDetayKapat);

    document.getElementById("arizaModal")
        .addEventListener("click", event => {

            if (event.target.id === "arizaModal") {
                arizaDetayKapat();
            }
        });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !document.getElementById("arizaModal").hidden) {

            arizaDetayKapat();
        }
    });
});



let formCihazlari = [];
let arizaKaydediliyor = false;

function secenekEkle(select, deger, metin) {
    const option = document.createElement("option");
    option.value = deger;
    option.textContent = metin;
    select.appendChild(option);
}

function arizaMesajGoster(mesaj, basarili = false) {
    const alan = document.getElementById("arizaFormMesaj");

    alan.textContent = mesaj;
    alan.className = basarili ? "form-success" : "form-error";
    alan.hidden = false;
}

async function yeniArizaAc() {

    const form = document.getElementById("yeniArizaForm");

    form.reset();

    document.getElementById("arizaFormMesaj").hidden = true;
    document.getElementById("yeniArizaModal").hidden = false;
    document.getElementById("arizaKaydet").disabled = true;

    document.body.style.overflow = "hidden";

    const konum = document.getElementById("arizaKonum");
    const kategori = document.getElementById("arizaKategori");
    const cihaz = document.getElementById("arizaCihaz");

    konum.innerHTML = '<option value="">Konum seçiniz</option>';
    kategori.innerHTML = '<option value="">Kategori seçiniz</option>';
    cihaz.innerHTML = '<option value="">Cihaz seçiniz</option>';

    cihaz.disabled = true;

    try {

        const response = await fetch("/api/ariza-form-verileri");

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok) {
            throw new Error("Form bilgileri alınamadı.");
        }

        const data = await response.json();

        formCihazlari = data.cihazlar;

        data.konumlar.forEach(k => {
            secenekEkle(
                konum,
                k.konum_id,
                `${k.kampus_adi} / ${k.bina_adi} / ${k.oda_no}`
            );
        });

        data.kategoriler.forEach(k => {
            secenekEkle(
                kategori,
                k.kategori_id,
                k.kategori_adi
            );
        });

        document.getElementById("arizaKaydet").disabled = false;
        document.getElementById("arizaBaslik").focus();

    } catch (error) {

        arizaMesajGoster(error.message);
    }
}

function cihazlariFiltrele() {

    const konumId = document.getElementById("arizaKonum").value;
    const cihaz = document.getElementById("arizaCihaz");

    cihaz.innerHTML =
        '<option value="">Cihaz seçiniz (isteğe bağlı)</option>';

    cihaz.disabled = !konumId;

    if (!konumId) return;

    formCihazlari
        .filter(c => Number(c.konum_id) === Number(konumId))
        .forEach(c => {

            secenekEkle(
                cihaz,
                c.varlik_id,
                `${c.envanter_kodu} - ${c.marka || ""} ${c.model || ""}`
            );

        });
}

function yeniArizaKapat() {

    if (arizaKaydediliyor) return;

    document.getElementById("yeniArizaModal").hidden = true;
    document.body.style.overflow = "";

    document.getElementById("yeniArizaBtn").focus();
}

async function yeniArizaKaydet(event) {

    event.preventDefault();

    if (arizaKaydediliyor) return;

    const form = event.target;
    const buton = document.getElementById("arizaKaydet");

    const formData = new FormData(form);

    formData.set(
        "csrf",
        document.getElementById("arizaCsrf").value
    );

    if (!formData.get("varlik_id")) {
        formData.delete("varlik_id");
    }

    arizaKaydediliyor = true;
    buton.disabled = true;
    buton.textContent = "Kaydediliyor...";

    document.getElementById("arizaFormMesaj").hidden = true;

    try {

        const response = await fetch("/api/arizalar", {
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
                    : "Girilen bilgileri kontrol edin."
            );
        }

        arizaMesajGoster(
            `Arıza başarıyla oluşturuldu. Talep No: #${data.talep_id}`,
            true
        );

        form.reset();

        await arizalariYukle();

        alert(`Arıza başarıyla oluşturuldu. Talep No: #${data.talep_id}`);

        arizaKaydediliyor = false;
        yeniArizaKapat();

    } catch (error) {

        arizaMesajGoster(error.message);

    } finally {

        arizaKaydediliyor = false;
        buton.disabled = false;
        buton.textContent = "Arıza Oluştur";
    }
}

document.addEventListener("DOMContentLoaded", () => {

    document.getElementById("yeniArizaBtn")
        .addEventListener("click", yeniArizaAc);

    document.getElementById("yeniArizaKapat")
        .addEventListener("click", yeniArizaKapat);

    document.getElementById("yeniArizaVazgec")
        .addEventListener("click", yeniArizaKapat);

    document.getElementById("arizaKonum")
        .addEventListener("change", cihazlariFiltrele);

    document.getElementById("yeniArizaForm")
        .addEventListener("submit", yeniArizaKaydet);

    document.getElementById("yeniArizaModal")
        .addEventListener("click", event => {

            if (event.target.id === "yeniArizaModal") {
                yeniArizaKapat();
            }
        });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !document.getElementById("yeniArizaModal").hidden) {

            yeniArizaKapat();
        }
    });
});



async function atamaPaneliniHazirla(ariza) {

    const panel = document.getElementById("atamaPaneli");

    if (!panel) return;

    panel.hidden = true;

    if (["Çözüldü", "Kapatıldı"].includes(ariza.durum_adi)) {
        return;
    }

    const select = document.getElementById("teknisyenSec");
    const buton = document.getElementById("atamaButon");

    document.getElementById("atamaTalepId").value = ariza.talep_id;
    document.getElementById("atamaMesaj").hidden = true;

    select.innerHTML = '<option value="">Teknisyen seçiniz</option>';

    buton.disabled = true;
    panel.hidden = false;

    try {

        const response = await fetch("/api/teknisyenler");

        if (!response.ok) {
            throw new Error("Teknisyen listesi alınamadı.");
        }

        const teknisyenler = await response.json();

        if (document.getElementById("atamaTalepId").value
            !== String(ariza.talep_id)) return;

        teknisyenler.forEach(t => {

            secenekEkle(
                select,
                t.kullanici_id,
                t.ad_soyad
            );

        });

        buton.disabled = false;

    } catch (error) {

        atamaMesajGoster(error.message);
    }
}


function atamaMesajGoster(mesaj, basarili = false) {

    const alan = document.getElementById("atamaMesaj");

    alan.textContent = mesaj;
    alan.className = basarili ? "form-success" : "form-error";
    alan.hidden = false;
}


async function teknisyenAta(event) {

    event.preventDefault();

    const talepId = document.getElementById("atamaTalepId").value;
    const teknisyenId = document.getElementById("teknisyenSec").value;
    const buton = document.getElementById("atamaButon");

    if (buton.disabled) return;

    if (!teknisyenId) {
        atamaMesajGoster("Lütfen bir teknisyen seçiniz.");
        return;
    }

    if (!confirm("Bu arızayı seçilen teknisyene atamak istiyor musunuz?")) {
        return;
    }

    const formData = new FormData();

    formData.append("teknisyen_id", teknisyenId);

    formData.append(
        "csrf",
        document.getElementById("atamaCsrf").value
    );

    buton.disabled = true;
    buton.textContent = "Atanıyor...";

    try {

        const response = await fetch(
            `/api/arizalar/${talepId}/ata`,
            {
                method: "POST",
                body: formData
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                typeof data.detail === "string"
                    ? data.detail
                    : "Atama işlemi başarısız."
            );
        }

        await arizalariYukle();

        if (!document.getElementById("arizaModal").hidden &&
            document.getElementById("atamaTalepId").value === talepId) {

            await arizaDetayAc(talepId);

            atamaMesajGoster(
                "Teknisyen başarıyla atandı.",
                true
            );
        }

    } catch (error) {

        atamaMesajGoster(error.message);

    } finally {

        buton.disabled = false;
        buton.textContent = "Teknisyen Ata";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    const form = document.getElementById("atamaForm");

    if (form) {
        form.addEventListener("submit", teknisyenAta);
    }
});



function durumPaneliniHazirla(ariza) {

    const panel = document.getElementById("durumPaneli");

    if (!panel) return;

    panel.hidden = true;

    const yonetici = panel.dataset.yonetici === "1";
    const kullanici = panel.dataset.kullanici;

    if (!yonetici &&
        ariza.sorumlu_teknisyen !== kullanici) {
        return;
    }

    let durumlar = [];

    switch (ariza.durum_adi) {

        case "Atandı":
            durumlar = [
                { id: 3, ad: "İşlemde" }
            ];
            break;

        case "İşlemde":
            durumlar = [
                { id: 4, ad: "Beklemede" },
                { id: 5, ad: "Çözüldü" }
            ];
            break;

        case "Beklemede":
            durumlar = [
                { id: 3, ad: "İşlemde" }
            ];
            break;

        case "Çözüldü":
            if (yonetici) {
                durumlar = [
                    { id: 6, ad: "Kapatıldı" }
                ];
            }
            break;
    }

    if (durumlar.length === 0) return;

    const select = document.getElementById("yeniDurumSec");

    select.innerHTML =
        '<option value="">Durum seçiniz</option>';

    durumlar.forEach(d => {
        secenekEkle(select, d.id, d.ad);
    });

    document.getElementById("durumTalepId").value =
        ariza.talep_id;

    document.getElementById("durumAciklama").value = "";

    document.getElementById("durumMesaj").hidden = true;

    document.getElementById("durumGuncelleBtn")
        .disabled = false;

    panel.hidden = false;
}


function durumMesajGoster(mesaj, basarili = false) {

    const alan = document.getElementById("durumMesaj");

    alan.textContent = mesaj;
    alan.className = basarili ? "form-success" : "form-error";
    alan.hidden = false;
}


async function durumGuncelle(event) {

    event.preventDefault();

    const talepId =
        document.getElementById("durumTalepId").value;

    const yeniDurum =
        document.getElementById("yeniDurumSec").value;

    const aciklama =
        document.getElementById("durumAciklama").value.trim();

    const buton =
        document.getElementById("durumGuncelleBtn");

    if (buton.disabled) return;

    if (!yeniDurum || !aciklama) {
        durumMesajGoster(
            "Durum seçiniz ve işlem açıklamasını giriniz."
        );
        return;
    }

    if (!confirm("Arıza durumunu güncellemek istiyor musunuz?")) {
        return;
    }

    const formData = new FormData();

    formData.append("yeni_durum_id", yeniDurum);
    formData.append("aciklama", aciklama);

    formData.append(
        "csrf",
        document.getElementById("durumCsrf").value
    );

    buton.disabled = true;
    buton.textContent = "Güncelleniyor...";

    let basarili = false;

    try {

        const response = await fetch(
            `/api/arizalar/${talepId}/durum`,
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
                    : "Durum güncellenemedi."
            );
        }

        basarili = true;

        await arizalariYukle();

        arizaDetayKapat();

        alert("Arıza durumu başarıyla güncellendi.");

    } catch (error) {

        durumMesajGoster(error.message);

    } finally {

        buton.disabled = basarili;
        buton.textContent = "Durumu Güncelle";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    const form = document.getElementById("durumForm");

    if (form) {
        form.addEventListener("submit", durumGuncelle);
    }
});
