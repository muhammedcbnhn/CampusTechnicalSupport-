
let arizaChart = null;
let cihazChart = null;

async function dashboardYukle() {

    try {
        const response = await fetch("/api/dashboard");

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok) {
            throw new Error("Veriler alınamadı.");
        }

        const data = await response.json();

        Object.entries(data).forEach(([key, value]) => {

            const element = document.getElementById(key);

            if (element) {
                element.textContent = value;
            }

        });

        grafikleriGuncelle(data);

    } catch (error) {

        console.error("Dashboard hatası:", error);

        document.querySelectorAll(".stat-card h2")
            .forEach(element => {
                element.textContent = "--";
            });

        if (arizaChart) {
            arizaChart.destroy();
            arizaChart = null;
        }

        if (cihazChart) {
            cihazChart.destroy();
            cihazChart = null;
        }
    }
}

function grafikleriGuncelle(data) {

    if (typeof Chart === "undefined") return;

    const arizaCanvas = document.getElementById("arizaGrafigi");
    const cihazCanvas = document.getElementById("cihazGrafigi");

    if (arizaCanvas) {

        const arizaVerileri = [
            data.acik_ariza,
            data.devam_eden_ariza - data.acik_ariza,
            data.tamamlanan_ariza
        ];

        if (arizaChart) {

            arizaChart.data.datasets[0].data = arizaVerileri;
            arizaChart.update();

        } else {

            arizaChart = new Chart(arizaCanvas, {
                type: "doughnut",
                data: {
                    labels: [
                        "Açık",
                        "Diğer Devam Eden",
                        "Tamamlanan"
                    ],
                    datasets: [{
                        data: arizaVerileri,
                        backgroundColor: [
                            "#ef4444",
                            "#f59e0b",
                            "#16a34a"
                        ],
                        borderWidth: 3,
                        borderColor: "#ffffff",
                        hoverOffset: 8
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: "65%",
                    plugins: {
                        legend: {
                            position: "bottom"
                        }
                    }
                }
            });
        }
    }

    if (cihazCanvas && data.toplam_cihaz !== undefined) {

        const cihazVerileri = [
            data.aktif_cihaz,
            data.bakimdaki_cihaz,
            data.toplam_cihaz -
                data.aktif_cihaz -
                data.bakimdaki_cihaz
        ];

        if (cihazChart) {

            cihazChart.data.datasets[0].data = cihazVerileri;
            cihazChart.update();

        } else {

            cihazChart = new Chart(cihazCanvas, {
                type: "bar",
                data: {
                    labels: ["Aktif", "Bakımda", "Diğer"],
                    datasets: [{
                        label: "Cihaz Sayısı",
                        data: cihazVerileri,
                        backgroundColor: [
                            "#2563eb",
                            "#f59e0b",
                            "#94a3b8"
                        ],
                        borderRadius: 8,
                        maxBarThickness: 60
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                precision: 0
                            }
                        }
                    },
                    plugins: {
                        legend: {
                            display: false
                        }
                    }
                }
            });
        }
    }
}

document.addEventListener("DOMContentLoaded", dashboardYukle);

setInterval(dashboardYukle, 30000);
