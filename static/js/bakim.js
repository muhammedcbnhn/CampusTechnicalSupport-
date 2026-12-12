
let bakimKayitlari = [];

const $ = id => document.getElementById(id);


function guvenliMetin(deger) {

    const element = document.createElement("div");

    element.textContent = deger ?? "-";

    return element.innerHTML;
}


function tarihFormatla(tarih) {

    if (!tarih) return "-";

    return new Date(tarih).toLocaleDateString("tr-TR");
}


async function bakimKayitlariniYukle() {

    try {

        const [kayitResponse, istatistikResponse] =
            await Promise.all([

                fetch("/api/bakim"),

                fetch("/api/bakim-istatistik")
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

            throw new Error("Bakım kayıtları alınamadı.");
        }

        bakimKayitlari = await kayitResponse.json();

        const istatistik =
            await istatistikResponse.json();

        istatistikleriGuncelle(istatistik);

        filtreleriDoldur();

        bakimKayitlariniFiltrele();

    } catch (error) {

        console.error(error);

        $("bakimKayitSayisi").textContent =
            "Bağlantı hatası";

        $("bakimTablosu").innerHTML = `
            <tr>
                <td colspan="9" class="empty-state">
                    Bakım kayıtları yüklenemedi.
                </td>
            </tr>
        `;

        $("toplam_bakim").textContent = "--";

        $("bakimdaki_cihaz").textContent = "--";

        $("bu_ay_bakim").textContent = "--";
    }
}


function istatistikleriGuncelle(data) {

    $("toplam_bakim").textContent =
        data.toplam_bakim;

    $("bakimdaki_cihaz").textContent =
        data.bakimdaki_cihaz;

    $("bu_ay_bakim").textContent =
        data.bu_ay_bakim;
}


function secenekEkle(select, deger) {

    const option = document.createElement("option");

    option.value = deger;

    option.textContent = deger;

    select.appendChild(option);
}


function filtreleriDoldur() {

    const turler = [...new Set(
        bakimKayitlari
            .map(b => b.bakim_turu)
            .filter(Boolean)
    )];

    const teknisyenler = [...new Set(
        bakimKayitlari
            .map(b => b.teknisyen)
            .filter(Boolean)
    )];

    const konumlar = [...new Set(
        bakimKayitlari
            .map(b => b.bina_adi)
            .filter(Boolean)
    )];

    $("bakimTurFiltre").innerHTML =
        '<option value="">Tüm Bakım Türleri</option>';

    $("bakimTeknisyenFiltre").innerHTML =
        '<option value="">Tüm Teknisyenler</option>';

    $("bakimKonumFiltre").innerHTML =
        '<option value="">Tüm Konumlar</option>';

    turler.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(t => secenekEkle(
            $("bakimTurFiltre"), t
        ));

    teknisyenler.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(t => secenekEkle(
            $("bakimTeknisyenFiltre"), t
        ));

    konumlar.sort((a, b) => a.localeCompare(b, "tr"))
        .forEach(k => secenekEkle(
            $("bakimKonumFiltre"), k
        ));
}


function tabloyuOlustur(kayitlar) {

    const tablo = $("bakimTablosu");

    $("bakimKayitSayisi").textContent =
        `${kayitlar.length} kayıt`;

    if (kayitlar.length === 0) {

        tablo.innerHTML = `
            <tr>
                <td colspan="9" class="empty-state">
                    Aramanıza uygun bakım kaydı bulunamadı.
                </td>
            </tr>
        `;

        return;
    }

    tablo.innerHTML = kayitlar.map(b => `
        <tr>

            <td>
                <strong>#${Number(b.bakim_id)}</strong>
            </td>

            <td>
                <strong>
                    ${guvenliMetin(b.envanter_kodu)}
                </strong>
            </td>

            <td>
                ${guvenliMetin(b.marka)}
                ${guvenliMetin(b.model)}
            </td>

            <td>
                <span class="status-badge status-islemde">
                    ${guvenliMetin(b.bakim_turu)}
                </span>
            </td>

            <td>
                ${guvenliMetin(b.teknisyen)}
            </td>

            <td>
                ${guvenliMetin(b.bina_adi)}
                /
                ${guvenliMetin(b.oda_no)}
            </td>

            <td>
                ${tarihFormatla(b.bakim_tarihi)}
            </td>

            <td>
                ${
                    b.talep_id != null
                        ? "#" + Number(b.talep_id)
                          + " — "
                          + guvenliMetin(b.ariza_basligi)
                        : "Bağımsız Bakım"
                }
            </td>

            <td>
                <button type="button"
        class="btn-detail"
        data-id="${Number(b.bakim_id)}">
    Detay
</button>
            </td>

        </tr>

    `).join("");
}


function bakimKayitlariniFiltrele() {

    const arama = $("bakimArama").value
        .trim()
        .toLocaleLowerCase("tr-TR");

    const tur = $("bakimTurFiltre").value;

    const teknisyen = $("bakimTeknisyenFiltre").value;

    const konum = $("bakimKonumFiltre").value;

    const filtrelenen = bakimKayitlari.filter(b => {

        const metin = [

            b.bakim_id,
            b.envanter_kodu,
            b.marka,
            b.model,
            b.cihaz_turu,
            b.bakim_turu,
            b.teknisyen,
            b.bina_adi,
            b.oda_no,
            b.aciklama,
            b.talep_id,
            b.ariza_basligi

        ].join(" ").toLocaleLowerCase("tr-TR");

        return metin.includes(arama)
            && (!tur || b.bakim_turu === tur)
            && (!teknisyen || b.teknisyen === teknisyen)
            && (!konum || b.bina_adi === konum);
    });

    tabloyuOlustur(filtrelenen);
}


document.addEventListener("DOMContentLoaded", () => {

    $("bakimArama").addEventListener(
        "input", bakimKayitlariniFiltrele
    );

    $("bakimTurFiltre").addEventListener(
        "change", bakimKayitlariniFiltrele
    );

    $("bakimTeknisyenFiltre").addEventListener(
        "change", bakimKayitlariniFiltrele
    );

    $("bakimKonumFiltre").addEventListener(
        "change", bakimKayitlariniFiltrele
    );

    $("bakimFiltreTemizle").addEventListener(
        "click", () => {

            $("bakimArama").value = "";

            $("bakimTurFiltre").value = "";

            $("bakimTeknisyenFiltre").value = "";

            $("bakimKonumFiltre").value = "";

            bakimKayitlariniFiltrele();
        }
    );

    bakimKayitlariniYukle();
});



let seciliBakim = null;
let sonBakimButonu = null;

function detayYaz(id, deger) {

    $(id).textContent = deger ?? "-";
}


function bakimDetayAc(bakimId) {

    const b = bakimKayitlari.find(
        kayit => Number(kayit.bakim_id) === Number(bakimId)
    );

    if (!b) {

        alert("Bakım kaydı bulunamadı.");
        return;
    }

    seciliBakim = b;

    detayYaz(
        "bakimModalBaslik",
        `Bakım Detayı — #${b.bakim_id}`
    );

    detayYaz(
        "bakimDetayBaslik",
        `${b.envanter_kodu} — ${b.marka} ${b.model}`
    );

    detayYaz("detayBakimId", `#${b.bakim_id}`);

    detayYaz("detayBakimEnvanter", b.envanter_kodu);

    detayYaz("detayBakimCihazTuru", b.cihaz_turu);

    detayYaz(
        "detayBakimCihaz",
        `${b.marka} ${b.model}`
    );

    detayYaz("detayBakimTuru", b.bakim_turu);

    detayYaz("detayBakimTeknisyen", b.teknisyen);

    detayYaz(
        "detayBakimTarih",
        tarihFormatla(b.bakim_tarihi)
    );

    detayYaz(
        "detayBakimKonum",
        `${b.bina_adi} / ${b.oda_no}`
    );

    detayYaz("detayBakimDurum", b.cihaz_durumu);

    detayYaz(
        "detayBakimAriza",
        b.talep_id != null
            ? `#${b.talep_id} — ${b.ariza_basligi}`
            : "Herhangi bir arıza talebiyle ilişkili değil."
    );

    detayYaz(
        "detayBakimAciklama",
        b.aciklama || "Bakım açıklaması bulunmuyor."
    );

    const yetki = $("bakimYetki").dataset;

const duzenleyebilir =
    yetki.yonetici === "1" ||
    Number(yetki.kullaniciId) ===
    Number(b.teknisyen_kullanici_id);

$("bakimDuzenleBtn").hidden = !duzenleyebilir;

    $("bakimModal").hidden = false;

    document.body.style.overflow = "hidden";

    $("bakimModal").querySelector(".modal-body")
        .scrollTop = 0;

    $("bakimModalKapat").focus();
}


function bakimDetayKapat() {

    $("bakimModal").hidden = true;

    document.body.style.overflow = "";

    if (sonBakimButonu && sonBakimButonu.isConnected) {

        sonBakimButonu.focus();
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("bakimTablosu").addEventListener("click", event => {

        const buton = event.target.closest(".btn-detail");

        if (buton) {

            sonBakimButonu = buton;

            bakimDetayAc(buton.dataset.id);
        }
    });

    $("bakimModalKapat").addEventListener(
        "click", bakimDetayKapat
    );

    $("bakimModalAltKapat").addEventListener(
        "click", bakimDetayKapat
    );

    $("bakimModal").addEventListener("click", event => {

        if (event.target.id === "bakimModal") {

            bakimDetayKapat();
        }
    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !$("bakimModal").hidden) {

            bakimDetayKapat();
        }
    });
});



let bakimFormVerileri = null;
let bakimKaydediliyor = false;
let bakimFormIstekNo = 0;


function bakimFormMesajGoster(mesaj) {

    const alan = $("bakimFormMesaj");

    alan.textContent = mesaj;
    alan.className = "form-error";
    alan.hidden = false;
}


function bakimSecenekEkle(select, deger, metin) {

    const option = document.createElement("option");

    option.value = deger;
    option.textContent = metin;

    select.appendChild(option);
}


function bugununTarihi() {

    const tarih = new Date();

    const yil = tarih.getFullYear();

    const ay = String(
        tarih.getMonth() + 1
    ).padStart(2, "0");

    const gun = String(
        tarih.getDate()
    ).padStart(2, "0");

    return `${yil}-${ay}-${gun}`;
}


function bakimArizalariniFiltrele() {

    const cihazId = $("bakimCihaz").value;

    const arizaSec = $("bakimAriza");

    arizaSec.innerHTML =
        '<option value="">Bağımsız Bakım</option>';

    if (!bakimFormVerileri || !cihazId) return;

    bakimFormVerileri.arizalar
        .filter(a =>
            Number(a.varlik_id) === Number(cihazId)
        )
        .forEach(a => {

            bakimSecenekEkle(
                arizaSec,
                a.talep_id,
                `#${a.talep_id} — ${a.baslik}`
            );
        });
}


async function yeniBakimAc() {

    const istekNo = ++bakimFormIstekNo;

    bakimFormVerileri = null;

    $("yeniBakimForm").reset();

    $("bakimFormMesaj").hidden = true;

    $("yeniBakimModal").hidden = false;

    $("bakimKaydet").disabled = true;

    document.body.style.overflow = "hidden";

    $("bakimTarih").value = bugununTarihi();

    $("bakimTarih").max = bugununTarihi();

    $("bakimCihaz").innerHTML =
        '<option value="">Cihaz seçiniz</option>';

    $("bakimTeknisyen").innerHTML =
        '<option value="">Teknisyen seçiniz</option>';

    $("bakimTuru").innerHTML =
        '<option value="">Bakım türü seçiniz</option>';

    $("bakimAriza").innerHTML =
        '<option value="">Bağımsız Bakım</option>';

    try {

        const response = await fetch(
            "/api/bakim-form-verileri"
        );

        if (response.status === 401) {

            window.location.href = "/login";
            return;
        }

        if (!response.ok) {

            throw new Error("Form bilgileri alınamadı.");
        }

        const data = await response.json();

        if (istekNo !== bakimFormIstekNo) return;

        bakimFormVerileri = data;

        data.cihazlar.forEach(c => {

            bakimSecenekEkle(
                $("bakimCihaz"),
                c.varlik_id,
                `${c.envanter_kodu} — ${c.marka} ${c.model}`
            );
        });

        data.teknisyenler.forEach(t => {

            bakimSecenekEkle(
                $("bakimTeknisyen"),
                t.kullanici_id,
                t.ad_soyad
            );
        });

        data.bakim_turleri.forEach(t => {

            bakimSecenekEkle(
                $("bakimTuru"),
                t,
                t
            );
        });

        if (!data.yonetici) {

            $("bakimTeknisyen").value =
                data.kullanici_id;
        }

        $("bakimKaydet").disabled = false;

        $("bakimCihaz").focus();

    } catch (error) {

        if (istekNo === bakimFormIstekNo) {

            bakimFormMesajGoster(error.message);
        }
    }
}


function yeniBakimKapat() {

    if (bakimKaydediliyor) return;

    bakimFormIstekNo++;

    $("yeniBakimModal").hidden = true;

    document.body.style.overflow = "";

    $("yeniBakimBtn").focus();
}


async function yeniBakimKaydet(event) {

    event.preventDefault();

    if (bakimKaydediliyor) return;

    const buton = $("bakimKaydet");

    if (buton.disabled) return;

    const formData = new FormData(event.target);

    if (!formData.get("talep_id")) {

        formData.delete("talep_id");
    }

    bakimKaydediliyor = true;

    buton.disabled = true;

    buton.textContent = "Kaydediliyor...";

    $("bakimFormMesaj").hidden = true;

    try {

        const response = await fetch("/api/bakim", {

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
                    : "Bakım bilgilerini kontrol ediniz."
            );
        }

        $("bakimArama").value = "";

        await bakimKayitlariniYukle();

        bakimKaydediliyor = false;

        yeniBakimKapat();

        alert(
            `Bakım kaydı başarıyla oluşturuldu. ID: ${data.bakim_id}`
        );

    } catch (error) {

        bakimFormMesajGoster(error.message);

    } finally {

        bakimKaydediliyor = false;

        buton.disabled = false;

        buton.textContent = "Bakımı Kaydet";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("yeniBakimBtn").addEventListener(
        "click", yeniBakimAc
    );

    $("yeniBakimKapat").addEventListener(
        "click", yeniBakimKapat
    );

    $("yeniBakimVazgec").addEventListener(
        "click", yeniBakimKapat
    );

    $("bakimCihaz").addEventListener(
        "change", bakimArizalariniFiltrele
    );

    $("yeniBakimForm").addEventListener(
        "submit", yeniBakimKaydet
    );

    $("yeniBakimModal").addEventListener("click", event => {

        if (event.target.id === "yeniBakimModal") {

            yeniBakimKapat();
        }
    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !$("yeniBakimModal").hidden) {

            yeniBakimKapat();
        }
    });
});



let bakimGuncelleniyor = false;
let bakimDuzenleIstekNo = 0;


function bakimDuzenleMesajGoster(mesaj) {

    const alan = $("bakimDuzenleMesaj");

    alan.textContent = mesaj;
    alan.className = "form-error";
    alan.hidden = false;
}


async function bakimDuzenleAc() {

    if (!seciliBakim || $("bakimDuzenleBtn").hidden) return;

    const b = seciliBakim;

    const istekNo = ++bakimDuzenleIstekNo;

    $("bakimDuzenleForm").reset();

    $("bakimDuzenleMesaj").hidden = true;

    $("bakimDuzenleKaydet").disabled = true;

    $("bakimModal").hidden = true;

    $("bakimDuzenleModal").hidden = false;

    $("bakimDuzenleBaslik").textContent =
        `Bakım Kaydını Düzenle — #${b.bakim_id}`;

    $("duzenleBakimId").value = b.bakim_id;

    $("duzenleBakimCihaz").value =
        `${b.envanter_kodu} — ${b.marka} ${b.model}`;

    $("duzenleBakimTeknisyen").value =
        b.teknisyen;

    $("duzenleBakimTarih").value =
        b.bakim_tarihi
            ? b.bakim_tarihi.substring(0, 10)
            : "";

    $("duzenleBakimTarih").max = bugununTarihi();

    $("duzenleBakimAciklama").value =
        b.aciklama ?? "";

    const turSec = $("duzenleBakimTuru");

    const arizaSec = $("duzenleBakimAriza");

    turSec.innerHTML =
        '<option value="">Bakım türü seçiniz</option>';

    arizaSec.innerHTML =
        '<option value="">Bağımsız Bakım</option>';

    try {

        const response = await fetch(
            "/api/bakim-form-verileri"
        );

        if (response.status === 401) {

            window.location.href = "/login";
            return;
        }

        if (!response.ok) {

            throw new Error("Form bilgileri alınamadı.");
        }

        const data = await response.json();

        if (istekNo !== bakimDuzenleIstekNo) return;

        data.bakim_turleri.forEach(t => {

            bakimSecenekEkle(
                turSec,
                t,
                t
            );
        });

        turSec.value = b.bakim_turu;

        data.arizalar
            .filter(a =>
                Number(a.varlik_id) === Number(b.varlik_id)
            )
            .forEach(a => {

                bakimSecenekEkle(
                    arizaSec,
                    a.talep_id,
                    `#${a.talep_id} — ${a.baslik}`
                );
            });

        if (b.talep_id != null) {

            arizaSec.value = b.talep_id;

            if (!arizaSec.value) {
                throw new Error(
                    "Mevcut arıza ilişkisi doğrulanamadı."
                );
            }

        } else {

            arizaSec.value = "";
        }

        $("bakimDuzenleKaydet").disabled = false;

        turSec.focus();

    } catch (error) {

        if (istekNo === bakimDuzenleIstekNo) {

            bakimDuzenleMesajGoster(error.message);
        }
    }
}


function bakimDuzenleKapat() {

    if (bakimGuncelleniyor) return;

    bakimDuzenleIstekNo++;

    $("bakimDuzenleModal").hidden = true;

    $("bakimModal").hidden = false;

    $("bakimDuzenleBtn").focus();
}


async function bakimDuzenleKaydet(event) {

    event.preventDefault();

    if (bakimGuncelleniyor) return;

    const buton = $("bakimDuzenleKaydet");

    if (buton.disabled) return;

    const bakimId = $("duzenleBakimId").value;

    const formData = new FormData(event.target);

    if (!formData.get("talep_id")) {

        formData.delete("talep_id");
    }

    bakimGuncelleniyor = true;

    buton.disabled = true;

    buton.textContent = "Kaydediliyor...";

    $("bakimDuzenleMesaj").hidden = true;

    try {

        const response = await fetch(
            `/api/bakim/${bakimId}`,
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
                    : "Bakım bilgilerini kontrol ediniz."
            );
        }

        $("bakimDuzenleModal").hidden = true;

        document.body.style.overflow = "";

        $("bakimArama").value = "";

        await bakimKayitlariniYukle();

        bakimDetayAc(bakimId);

        alert("Bakım kaydı başarıyla güncellendi.");

    } catch (error) {

        bakimDuzenleMesajGoster(error.message);

    } finally {

        bakimGuncelleniyor = false;

        buton.disabled = false;

        buton.textContent = "Değişiklikleri Kaydet";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("bakimDuzenleBtn").addEventListener(
        "click", bakimDuzenleAc
    );

    $("bakimDuzenleKapat").addEventListener(
        "click", bakimDuzenleKapat
    );

    $("bakimDuzenleVazgec").addEventListener(
        "click", bakimDuzenleKapat
    );

    $("bakimDuzenleForm").addEventListener(
        "submit", bakimDuzenleKaydet
    );

    $("bakimDuzenleModal").addEventListener("click", event => {

        if (event.target.id === "bakimDuzenleModal") {

            bakimDuzenleKapat();
        }
    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            !$("bakimDuzenleModal").hidden) {

            bakimDuzenleKapat();
        }
    });
});
