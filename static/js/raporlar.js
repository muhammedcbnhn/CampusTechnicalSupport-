
const grafikler = {};

const renkler = [
    "#2563eb",
    "#8b5cf6",
    "#f59e0b",
    "#ef4444",
    "#16a34a",
    "#64748b",
    "#06b6d4",
    "#ec4899"
];

const $ = id => document.getElementById(id);

const paraFormatla = deger =>
    Number(deger).toLocaleString("tr-TR", {
        style: "currency",
        currency: "TRY",
        maximumFractionDigits: 2
    });


function grafikOlustur(id, tur, etiketler, veriSetleri, ekAyarlar = {}) {

    if (grafikler[id]) {

        grafikler[id].destroy();
    }

    grafikler[id] = new Chart($(id), {

        type: tur,

        data: {
            labels: etiketler,
            datasets: veriSetleri
        },

        options: {

            responsive: true,

            maintainAspectRatio: false,

            plugins: {

                legend: {
                    position: "bottom",
                    labels: {
                        padding: 18,
                        usePointStyle: true,
                        font: {
                            size: 12
                        }
                    }
                }
            },

            ...ekAyarlar
        }
    });
}


function istatistikleriGuncelle(data) {

    const toplamAriza = data.ariza_durum.reduce(
        (toplam, r) => toplam + Number(r.ariza_sayisi), 0
    );

    const tamamlanan = data.ariza_durum
        .filter(r => [5, 6].includes(Number(r.durum_id)))
        .reduce(
            (toplam, r) => toplam + Number(r.ariza_sayisi), 0
        );

    const toplamCihaz = data.envanter_tur.reduce(
        (toplam, r) => toplam + Number(r.cihaz_sayisi), 0
    );

    const toplamMaliyet = data.envanter_maliyet.reduce(
        (toplam, r) => toplam + Number(r.toplam_maliyet), 0
    );

    const toplamBakim = data.bakim_tur.reduce(
        (toplam, r) => toplam + Number(r.bakim_sayisi), 0
    );

    const oran = toplamAriza
        ? tamamlanan / toplamAriza * 100
        : 0;

    $("raporToplamAriza").textContent = toplamAriza;

    $("raporTamamlanmaOrani").textContent =
        "%" + oran.toLocaleString("tr-TR", {
            maximumFractionDigits: 1
        });

    $("raporDevamEden").textContent =
        toplamAriza - tamamlanan;

    $("raporToplamCihaz").textContent = toplamCihaz;

    $("raporToplamMaliyet").textContent =
        paraFormatla(toplamMaliyet);

    $("raporToplamBakim").textContent = toplamBakim;
}


function grafikleriGuncelle(data) {

    // 1. Arıza durum dağılımı

    grafikOlustur(
        "arizaDurumGrafik",
        "doughnut",

        data.ariza_durum.map(r => r.durum_adi),

        [{
            data: data.ariza_durum.map(r => r.ariza_sayisi),
            backgroundColor: renkler,
            borderWidth: 2,
            borderColor: "#ffffff"
        }],

        {
            cutout: "65%"
        }
    );


    // 2. Arıza kategori analizi

    grafikOlustur(
        "arizaKategoriGrafik",
        "bar",

        data.ariza_kategori.map(r => r.kategori_adi),

        [{
            label: "Arıza Sayısı",
            data: data.ariza_kategori.map(r => r.ariza_sayisi),
            backgroundColor: "#2563eb",
            borderRadius: 6
        }],

        {
            indexAxis: "y",
            scales: {
                x: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    );


    // 3. Aylık arıza analizi

    const aylar = [
        "Ocak", "Şubat", "Mart", "Nisan",
        "Mayıs", "Haziran", "Temmuz", "Ağustos",
        "Eylül", "Ekim", "Kasım", "Aralık"
    ];

    grafikOlustur(
        "aylikArizaGrafik",
        "line",

        data.aylik_ariza.map(
            r => `${aylar[r.ay - 1]} ${r.yil}`
        ),

        [
            {
                label: "Toplam Arıza",
                data: data.aylik_ariza.map(r => r.toplam_ariza),
                borderColor: "#2563eb",
                backgroundColor: "#2563eb20",
                fill: true,
                tension: 0.3,
                pointRadius: 5
            },

            {
                label: "Tamamlanan Arıza",
                data: data.aylik_ariza.map(
                    r => r.tamamlanan_ariza
                ),
                borderColor: "#16a34a",
                backgroundColor: "#16a34a20",
                tension: 0.3,
                pointRadius: 5
            }
        ],

        {
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    );


    // 4. Cihaz envanteri analizi

    grafikOlustur(
        "envanterTurGrafik",
        "bar",

        data.envanter_tur.map(r => r.tur_adi),

        [
            {
                label: "Aktif",
                data: data.envanter_tur.map(r => r.aktif_cihaz),
                backgroundColor: "#16a34a",
                borderRadius: 4
            },

            {
                label: "Bakımda",
                data: data.envanter_tur.map(r => r.bakimdaki_cihaz),
                backgroundColor: "#f59e0b",
                borderRadius: 4
            },

            {
                label: "Hurda",
                data: data.envanter_tur.map(r => r.hurda_cihaz),
                backgroundColor: "#64748b",
                borderRadius: 4
            }
        ],

        {
            scales: {
                x: {
                    stacked: true
                },
                y: {
                    stacked: true,
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    );


    // 5. Envanter maliyet analizi

    grafikOlustur(
        "envanterMaliyetGrafik",
        "bar",

        data.envanter_maliyet.map(r => r.tur_adi),

        [{
            label: "Bilinen Satın Alma Maliyeti",
            data: data.envanter_maliyet.map(
                r => Number(r.toplam_maliyet)
            ),
            backgroundColor: "#8b5cf6",
            borderRadius: 6
        }],

        {
            indexAxis: "y",

            scales: {
                x: {
                    beginAtZero: true,
                    ticks: {
                        callback: deger => paraFormatla(deger)
                    }
                }
            },

            plugins: {
                legend: {
                    position: "bottom"
                },
                tooltip: {
                    callbacks: {
                        label: context =>
                            paraFormatla(context.raw)
                    }
                }
            }
        }
    );


    // 6. Teknisyen görev analizi

    grafikOlustur(
        "teknisyenGrafik",
        "bar",

        data.teknisyen_performans.map(r => r.ad_soyad),

        [
            {
                label: "Toplam Görev",
                data: data.teknisyen_performans.map(
                    r => r.toplam_gorev
                ),
                backgroundColor: "#2563eb",
                borderRadius: 5
            },

            {
                label: "Devam Eden Görev",
                data: data.teknisyen_performans.map(
                    r => r.devam_eden_gorev
                ),
                backgroundColor: "#f59e0b",
                borderRadius: 5
            },

            {
                label: "Sona Eren Görev",
                data: data.teknisyen_performans.map(
                    r => r.sona_eren_gorev
                ),
                backgroundColor: "#16a34a",
                borderRadius: 5
            }
        ],

        {
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    );


    // 7. Bakım türü analizi

    grafikOlustur(
        "bakimTurGrafik",
        "doughnut",

        data.bakim_tur.map(r => r.bakim_turu),

        [{
            data: data.bakim_tur.map(r => r.bakim_sayisi),
            backgroundColor: renkler,
            borderWidth: 2,
            borderColor: "#ffffff"
        }],

        {
            cutout: "60%"
        }
    );


    // 8. Bina bazlı arıza analizi

    grafikOlustur(
        "binaArizaGrafik",
        "bar",

        data.bina_ariza.map(
            r => `${r.kampus_adi} / ${r.bina_adi}`
        ),

        [
            {
                label: "Devam Eden",
                data: data.bina_ariza.map(
                    r => r.devam_eden_ariza
                ),
                backgroundColor: "#f59e0b",
                borderRadius: 4
            },

            {
                label: "Tamamlanan",
                data: data.bina_ariza.map(
                    r => r.tamamlanan_ariza
                ),
                backgroundColor: "#16a34a",
                borderRadius: 4
            }
        ],

        {
            indexAxis: "y",

            scales: {
                x: {
                    stacked: true,
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                },
                y: {
                    stacked: true
                }
            }
        }
    );
}


async function raporlariYukle() {

    const buton = $("raporYenileBtn");
    const hata = $("raporHataMesaji");

    buton.disabled = true;
    buton.textContent = "Yükleniyor...";

    hata.hidden = true;

    try {

        const response = await fetch("/api/raporlar");

        if (response.status === 401) {

            window.location.href = "/login";
            return;
        }

        if (!response.ok) {

            throw new Error("Rapor verileri alınamadı.");
        }

       const data = await response.json();

raporVerileri = data;
raporTablosunuOlustur();

        istatistikleriGuncelle(data);

        if (typeof Chart === "undefined") {

            throw new Error(
                "Grafik kütüphanesi yüklenemedi. İnternet bağlantısını kontrol ediniz."
            );
        }

        grafikleriGuncelle(data);

        $("raporGuncellemeTarihi").textContent =
            "Son güncelleme: " +
            new Date().toLocaleString("tr-TR");

    } catch (error) {

        hata.textContent = error.message;
        hata.hidden = false;

    } finally {

        buton.disabled = false;
        buton.textContent = "Raporları Yenile";
    }
}


document.addEventListener("DOMContentLoaded", () => {

    $("raporYenileBtn").addEventListener(
        "click", raporlariYukle
    );

    raporlariYukle();
});



let raporVerileri = {};

const raporSutunlari = {

    ariza_durum: {
        durum_adi: "Arıza Durumu",
        ariza_sayisi: "Arıza Sayısı"
    },

    ariza_kategori: {
        kategori_adi: "Kategori",
        ariza_sayisi: "Arıza Sayısı"
    },

    aylik_ariza: {
        yil: "Yıl",
        ay: "Ay",
        toplam_ariza: "Toplam Arıza",
        tamamlanan_ariza: "Tamamlanan Arıza"
    },

    envanter_tur: {
        tur_adi: "Cihaz Türü",
        cihaz_sayisi: "Toplam Cihaz",
        aktif_cihaz: "Aktif",
        bakimdaki_cihaz: "Bakımda",
        hurda_cihaz: "Hurda"
    },

    envanter_maliyet: {
        tur_adi: "Cihaz Türü",
        cihaz_sayisi: "Cihaz Sayısı",
        maliyeti_bilinen_cihaz: "Maliyeti Bilinen",
        toplam_maliyet: "Toplam Maliyet (TL)",
        ortalama_maliyet: "Ortalama Maliyet (TL)"
    },

    teknisyen_performans: {
        ad_soyad: "Teknisyen",
        toplam_gorev: "Toplam Görev",
        devam_eden_gorev: "Devam Eden",
        sona_eren_gorev: "Sona Eren"
    },

    bakim_tur: {
        bakim_turu: "Bakım Türü",
        bakim_sayisi: "Bakım Sayısı",
        son_bakim_tarihi: "Son Bakım"
    },

    bina_ariza: {
        kampus_adi: "Kampüs",
        bina_adi: "Bina",
        toplam_ariza: "Toplam Arıza",
        devam_eden_ariza: "Devam Eden",
        tamamlanan_ariza: "Tamamlanan"
    }
};


function raporTablosunuOlustur() {

    const tur = $("raporSecimi").value;

    const veriler = raporVerileri[tur] || [];

    const sutunlar = raporSutunlari[tur];

    const baslik = $("raporTabloBaslik");

    const govde = $("raporTabloGovde");

    baslik.replaceChildren();
    govde.replaceChildren();

    const baslikSatiri = document.createElement("tr");

    Object.values(sutunlar).forEach(ad => {

        const th = document.createElement("th");

        th.textContent = ad;

        baslikSatiri.appendChild(th);
    });

    baslik.appendChild(baslikSatiri);

    veriler.forEach(kayit => {

        const tr = document.createElement("tr");

        Object.keys(sutunlar).forEach(alan => {

            const td = document.createElement("td");

            let deger = kayit[alan];

            if (
                alan.includes("maliyet") &&
                alan !== "maliyeti_bilinen_cihaz" &&
                deger != null
            ) {

                deger = paraFormatla(deger);
            }

            td.textContent = deger ?? "-";

            tr.appendChild(td);
        });

        govde.appendChild(tr);
    });

    if (veriler.length === 0) {

        const tr = document.createElement("tr");
        const td = document.createElement("td");

        td.colSpan = Object.keys(sutunlar).length;
        td.textContent = "Rapor kaydı bulunamadı.";

        tr.appendChild(td);
        govde.appendChild(tr);
    }

    $("raporKayitSayisi").textContent =
        `${veriler.length} kayıt`;

    $("raporCsvBtn").disabled =
        veriler.length === 0;
}


function csvHucre(deger) {

    let metin = String(deger ?? "");

    if (typeof deger === "string" &&
        /^[\s]*[=+\-@]/.test(metin)) {

        metin = "'" + metin;
    }

    return '"' + metin.replace(/"/g, '""') + '"';
}


function raporCsvIndir() {

    const tur = $("raporSecimi").value;

    const veriler = raporVerileri[tur] || [];

    if (!veriler.length) return;

    const sutunlar = raporSutunlari[tur];

    const satirlar = [

        Object.values(sutunlar)
            .map(csvHucre)
            .join(";")

    ];

    veriler.forEach(kayit => {

        satirlar.push(

            Object.keys(sutunlar)
                .map(alan => csvHucre(kayit[alan]))
                .join(";")
        );
    });

    const csv = "\uFEFF" + satirlar.join("\r\n");

    const blob = new Blob(
        [csv],
        {type: "text/csv;charset=utf-8;"}
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
        `rapor_${tur}_${new Date().toISOString().slice(0, 10)}.csv`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}


document.addEventListener("DOMContentLoaded", () => {

    $("raporSecimi").addEventListener(
        "change", raporTablosunuOlustur
    );

    $("raporCsvBtn").addEventListener(
        "click", raporCsvIndir
    );
});
