
let agKayitlari = [];

const $ = id => document.getElementById(id);

function guvenliMetin(deger) {

    const element = document.createElement("div");

    element.textContent = deger ?? "-";

    return element.innerHTML;
}


function ipTanimli(kayit) {

    return Boolean(
        String(kayit.ip_adresi ?? "").trim()
    );
}


async function agKayitlariniYukle() {

    try {

        const response = await fetch("/api/ag");

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok) {
            throw new Error("Ağ kayıtları alınamadı.");
        }

        agKayitlari = await response.json();

        istatistikleriGuncelle();
        filtreleriDoldur();
        agKayitlariniFiltrele();

    } catch (error) {

        console.error(error);

        $("agKayitSayisi").textContent = "Bağlantı hatası";

        $("agTablosu").innerHTML = `
            <tr>
                <td colspan="9" class="empty-state">
                    Ağ kayıtları yüklenemedi.
                </td>
            </tr>
        `;

        $("toplam_arayuz").textContent = "--";
        $("ip_tanimli").textContent = "--";
        $("aga_kayitli_cihaz").textContent = "--";
    }
}


function istatistikleriGuncelle() {

    $("toplam_arayuz").textContent =
        agKayitlari.length;

    $("ip_tanimli").textContent =
        agKayitlari.filter(ipTanimli).length;

    $("aga_kayitli_cihaz").textContent =
        new Set(
            agKayitlari.map(a => a.varlik_id)
        ).size;
}


function secenekEkle(select, deger) {

    const option = document.createElement("option");

    option.value = deger;
    option.textContent = deger;

    select.appendChild(option);
}


function filtreleriDoldur() {

    const turler = [...new Set(
        agKayitlari.map(a => a.cihaz_turu)
            .filter(Boolean)
    )];

    const konumlar = [...new Set(
        agKayitlari.map(a => a.bina_adi)
            .filter(Boolean)
    )];

    $("agTurFiltre").innerHTML =
        '<option value="">Tüm Cihaz Türleri</option>';

    $("agKonumFiltre").innerHTML =
        '<option value="">Tüm Konumlar</option>';

    turler.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(t => secenekEkle($("agTurFiltre"), t));

    konumlar.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(k => secenekEkle($("agKonumFiltre"), k));
}


function tabloyuOlustur(kayitlar) {

    $("agKayitSayisi").textContent =
        `${kayitlar.length} kayıt`;

    const tablo = $("agTablosu");

    if (kayitlar.length === 0) {

        tablo.innerHTML = `
            <tr>
                <td colspan="9" class="empty-state">
                    Aramanıza uygun ağ kaydı bulunamadı.
                </td>
            </tr>
        `;

        return;
    }

    tablo.innerHTML = kayitlar.map(a => `
        <tr>

            <td>
                <strong>
                    ${guvenliMetin(a.envanter_kodu)}
                </strong>
            </td>

            <td>${guvenliMetin(a.cihaz_turu)}</td>

            <td>
                ${guvenliMetin(a.marka)}
                ${guvenliMetin(a.model)}
            </td>

            <td>${guvenliMetin(a.arayuz_adi)}</td>

            <td>
                <strong>
                    ${guvenliMetin(a.ip_adresi || "-")}
                </strong>
            </td>

            <td>${guvenliMetin(a.mac_adresi)}</td>

            <td>
                ${guvenliMetin(a.bina_adi)}
                /
                ${guvenliMetin(a.oda_no)}
            </td>

            <td>
                <span class="status-badge ${
                    ipTanimli(a)
                        ? "status-cozuldu"
                        : "status-kapatildi"
                }">
                    ${ipTanimli(a) ? "Tanımlı" : "Tanımsız"}
                </span>
            </td>

            
<td>
    <div class="ag-islem-butonlari">

        <button type="button"
                class="btn-detail"
                data-id="${Number(a.arayuz_id)}">
            Düzenle
        </button>

        ${$("agSilmeCsrf").dataset.yonetici === "1" ? `
            <button type="button"
                    class="btn-ag-sil"
                    data-id="${Number(a.arayuz_id)}">
                Sil
            </button>
        ` : ""}

    </div>
</td>


        </tr>
    `).join("");
}


function agKayitlariniFiltrele() {

    const arama = $("agArama").value
        .trim()
        .toLocaleLowerCase("tr-TR");

    const tur = $("agTurFiltre").value;

    const konum = $("agKonumFiltre").value;

    const ipDurum = $("ipDurumFiltre").value;

    const filtrelenen = agKayitlari.filter(a => {

        const metin = [
            a.envanter_kodu,
            a.cihaz_turu,
            a.marka,
            a.model,
            a.arayuz_adi,
            a.ip_adresi,
            a.mac_adresi,
            a.kampus_adi,
            a.bina_adi,
            a.oda_no
        ].join(" ").toLocaleLowerCase("tr-TR");

        return metin.includes(arama)
            && (!tur || a.cihaz_turu === tur)
            && (!konum || a.bina_adi === konum)
            && (
                !ipDurum
                || (ipDurum === "var" && ipTanimli(a))
                || (ipDurum === "yok" && !ipTanimli(a))
            );
    });

    tabloyuOlustur(filtrelenen);
}


document.addEventListener("DOMContentLoaded", () => {

    $("agArama").addEventListener(
        "input", agKayitlariniFiltrele
    );

    $("agTurFiltre").addEventListener(
        "change", agKayitlariniFiltrele
    );

    $("agKonumFiltre").addEventListener(
        "change", agKayitlariniFiltrele
    );

    $("ipDurumFiltre").addEventListener(
        "change", agKayitlariniFiltrele
    );

    $("agFiltreTemizle").addEventListener("click", () => {

        $("agArama").value = "";
        $("agTurFiltre").value = "";
        $("agKonumFiltre").value = "";
        $("ipDurumFiltre").value = "";

        agKayitlariniFiltrele();
    });

    agKayitlariniYukle();
});



let arayuzKaydediliyor = false;
let agFormIstekNo = 0;

function agFormMesajGoster(mesaj) {

    const alan = $("agFormMesaj");

    alan.textContent = mesaj;
    alan.className = "form-error";
    alan.hidden = false;
}


async function yeniArayuzAc() {

    const istekNo = ++agFormIstekNo;

    $("yeniArayuzForm").reset();
    $("agFormMesaj").hidden = true;
    $("yeniArayuzModal").hidden = false;
    $("arayuzKaydet").disabled = true;

    document.body.style.overflow = "hidden";

    const cihazSec = $("agCihaz");

    cihazSec.innerHTML =
        '<option value="">Cihaz seçiniz</option>';

    try {

        const response = await fetch(
            "/api/ag-form-verileri"
        );

        if (response.status === 401) {

            window.location.href = "/login";
            return;
        }

        if (!response.ok) {

            throw new Error("Cihaz bilgileri alınamadı.");
        }

        const data = await response.json();

        if (istekNo !== agFormIstekNo) return;

        data.cihazlar.forEach(c => {

            const option = document.createElement("option");

            option.value = c.varlik_id;

            option.textContent =
                `${c.envanter_kodu} — ${c.marka} ${c.model}`;

            cihazSec.appendChild(option);
        });

        $("arayuzKaydet").disabled = false;

        cihazSec.focus();

    } catch (error) {

        if (istekNo === agFormIstekNo) {
            agFormMesajGoster(error.message);
        }
    }
}


function yeniArayuzKapat() {

    if (arayuzKaydediliyor) return;

    agFormIstekNo++;

    $("yeniArayuzModal").hidden = true;

    document.body.style.overflow = "";

    $("yeniArayuzBtn").focus();
}


async function yeniArayuzKaydet(event) {

    event.preventDefault();

    if (arayuzKaydediliyor) return;

    const buton = $("arayuzKaydet");

    if (buton.disabled) return;

    const formData = new FormData(event.target);

    arayuzKaydediliyor = true;

    buton.disabled = true;
    buton.textContent = "Kaydediliyor...";

    $("agFormMesaj").hidden = true;

    try {

        const response = await fetch("/api/ag", {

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
                    : "Ağ bilgilerini kontrol ediniz."
            );
        }

        $("agArama").value = "";
        $("ipDurumFiltre").value = "";

        await agKayitlariniYukle();

        arayuzKaydediliyor = false;

        yeniArayuzKapat();

        alert(
            `Ağ arayüzü başarıyla oluşturuldu. ID: ${data.arayuz_id}`
        );

    } catch (error) {

        agFormMesajGoster(error.message);

    } finally {

        arayuzKaydediliyor = false;

        buton.disabled = false;

        buton.textContent = "Arayüzü Kaydet";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("yeniArayuzBtn").addEventListener(
        "click", yeniArayuzAc
    );

    $("yeniArayuzKapat").addEventListener(
        "click", yeniArayuzKapat
    );

    $("yeniArayuzVazgec").addEventListener(
        "click", yeniArayuzKapat
    );

    $("yeniArayuzForm").addEventListener(
        "submit", yeniArayuzKaydet
    );

    $("yeniArayuzModal").addEventListener("click", event => {

        if (event.target.id === "yeniArayuzModal") {

            yeniArayuzKapat();
        }
    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !$("yeniArayuzModal").hidden) {

            yeniArayuzKapat();
        }
    });
});



let agGuncelleniyor = false;
let sonAgButonu = null;

function agDuzenleMesajGoster(mesaj) {

    const alan = $("agDuzenleMesaj");

    alan.textContent = mesaj;
    alan.className = "form-error";
    alan.hidden = false;
}


function agDuzenleAc(arayuzId) {

    const a = agKayitlari.find(
        kayit => Number(kayit.arayuz_id) === Number(arayuzId)
    );

    if (!a) {
        alert("Ağ arayüzü bulunamadı.");
        return;
    }

    $("agDuzenleForm").reset();

    $("agDuzenleMesaj").hidden = true;

    $("duzenleArayuzId").value = a.arayuz_id;

    $("duzenleAgCihaz").value =
        `${a.envanter_kodu} — ${a.marka} ${a.model}`;

    $("duzenleArayuzAdi").value =
        a.arayuz_adi ?? "";

    $("duzenleIpAdresi").value =
        a.ip_adresi ?? "";

    $("duzenleMacAdresi").value =
        a.mac_adresi ?? "";

    $("agDuzenleBaslik").textContent =
        `Ağ Arayüzünü Düzenle — ${a.envanter_kodu}`;

    $("agDuzenleKaydet").disabled = false;

    $("agDuzenleModal").hidden = false;

    document.body.style.overflow = "hidden";

    $("duzenleArayuzAdi").focus();
}


function agDuzenleKapat() {

    if (agGuncelleniyor) return;

    $("agDuzenleModal").hidden = true;

    document.body.style.overflow = "";

    if (sonAgButonu && sonAgButonu.isConnected) {
        sonAgButonu.focus();
    } else {
        $("agArama").focus();
    }
}


async function agDuzenleKaydet(event) {

    event.preventDefault();

    if (agGuncelleniyor) return;

    const buton = $("agDuzenleKaydet");

    if (buton.disabled) return;

    const arayuzId = $("duzenleArayuzId").value;

    const formData = new FormData(event.target);

    agGuncelleniyor = true;

    buton.disabled = true;
    buton.textContent = "Kaydediliyor...";

    $("agDuzenleMesaj").hidden = true;

    try {

        const response = await fetch(
            `/api/ag/${arayuzId}`,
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
                    : "Ağ bilgilerini kontrol ediniz."
            );
        }

        $("agArama").value = "";
        $("ipDurumFiltre").value = "";

        await agKayitlariniYukle();

        agGuncelleniyor = false;

        agDuzenleKapat();

        alert("Ağ arayüzü başarıyla güncellendi.");

    } catch (error) {

        agDuzenleMesajGoster(error.message);

    } finally {

        agGuncelleniyor = false;

        buton.disabled = false;

        buton.textContent = "Değişiklikleri Kaydet";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("agTablosu").addEventListener("click", event => {

        const buton = event.target.closest(".btn-detail");

        if (buton) {

            sonAgButonu = buton;

            agDuzenleAc(buton.dataset.id);
        }
    });

    $("agDuzenleKapat").addEventListener(
        "click", agDuzenleKapat
    );

    $("agDuzenleVazgec").addEventListener(
        "click", agDuzenleKapat
    );

    $("agDuzenleForm").addEventListener(
        "submit", agDuzenleKaydet
    );

    $("agDuzenleModal").addEventListener("click", event => {

        if (event.target.id === "agDuzenleModal") {
            agDuzenleKapat();
        }
    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !$("agDuzenleModal").hidden) {

            agDuzenleKapat();
        }
    });
});



let agSiliniyor = false;

async function agArayuzuSil(arayuzId) {

    if (agSiliniyor) return;

    const a = agKayitlari.find(
        kayit => Number(kayit.arayuz_id) === Number(arayuzId)
    );

    if (!a) {
        alert("Ağ arayüzü bulunamadı.");
        return;
    }

    const onay = confirm(
        `${a.envanter_kodu} — ${a.arayuz_adi}\n` +
        `IP Adresi: ${a.ip_adresi || "-"}\n\n` +
        "Bu ağ arayüzü kalıcı olarak silinecektir.\n" +
        "Silmek istediğinize emin misiniz?"
    );

    if (!onay) return;

    const formData = new FormData();

    formData.append(
        "csrf",
        $("agSilmeCsrf").value
    );

    agSiliniyor = true;

    try {

        const response = await fetch(
            `/api/ag/${arayuzId}`,
            {
                method: "DELETE",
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
                    : "Silme işlemi başarısız."
            );
        }

        $("agArama").value = "";
        $("ipDurumFiltre").value = "";

        await agKayitlariniYukle();

        alert("Ağ arayüzü başarıyla silindi.");

    } catch (error) {

        alert(error.message);

    } finally {

        agSiliniyor = false;
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("agTablosu").addEventListener("click", event => {

        const buton = event.target.closest(".btn-ag-sil");

        if (buton) {

            agArayuzuSil(buton.dataset.id);
        }
    });
});
