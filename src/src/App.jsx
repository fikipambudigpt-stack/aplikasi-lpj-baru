import React, { useMemo, useState } from "react";

const formatRupiah = (value) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const today = new Date().toISOString().slice(0, 10);
const currentMonth = today.slice(0, 7);
const emptyReceiptItem = { name: "", qty: 1, price: "" };
const sampleTransactions = [];

function getReceiptTotal(receiptItems = []) {
  return receiptItems.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.price || 0), 0);
}

function escapeCSV(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function buildExpenseRows(expenses) {
  const rows = expenses.flatMap((item) => {
    const receiptItems = item.receiptItems || [];

    return receiptItems.map((receiptItem, index) => [
      item.date,
      receiptItem.name,
      receiptItem.qty,
      receiptItem.price,
      Number(receiptItem.qty || 0) * Number(receiptItem.price || 0),
      index === 0 ? item.amount : "",
    ]);
  });

  const totalExpense = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  rows.push(["", "", "", "TOTAL PENGELUARAN", totalExpense, totalExpense]);
  return rows;
}

function buildCSV(header, rows) {
  const lineBreak = String.fromCharCode(13, 10);
  return [header, ...rows].map((row) => row.map(escapeCSV).join(",")).join(lineBreak);
}

function makeCSVDataUrl(csvContent) {
  const csvWithBom = String.fromCharCode(65279) + csvContent;
  return "data:text/csv;charset=utf-8," + encodeURIComponent(csvWithBom);
}

function runSelfTests() {
  const items = [
    { name: "Kertas", qty: 2, price: 10000 },
    { name: "Spidol", qty: 3, price: 5000 },
  ];

  console.assert(getReceiptTotal(items) === 35000, "getReceiptTotal harus menghitung subtotal item dengan benar");
  console.assert(getReceiptTotal([]) === 0, "getReceiptTotal harus menghasilkan 0 untuk item kosong");
  console.assert(escapeCSV('A "B"') === '"A ""B"""', "escapeCSV harus menggandakan tanda kutip");

  const rows = buildExpenseRows([
    {
      date: "2026-05-12",
      category: "Dana Keluar",
      description: "Pengeluaran Barang",
      amount: 35000,
      receiptItems: items,
    },
  ]);

  console.assert(rows.length === 3, "buildExpenseRows harus membuat 2 baris item dan 1 baris total");
  console.assert(rows[2][4] === 35000, "baris total harus berisi total pengeluaran pada kolom subtotal");

  const emptyRows = buildExpenseRows([]);
  console.assert(emptyRows.length === 1, "buildExpenseRows kosong tetap membuat baris total");
  console.assert(emptyRows[0][4] === 0, "baris total kosong harus bernilai 0");

  const csv = buildCSV(["A", "B"], [["Satu", "Dua"]]);
  console.assert(csv.includes('"A","B"'), "buildCSV harus membuat header CSV");

  const dataUrl = makeCSVDataUrl(csv);
  console.assert(dataUrl.startsWith("data:text/csv"), "makeCSVDataUrl harus membuat data URL CSV");
}

if (typeof console !== "undefined") {
  runSelfTests();
}

export default function FinanceReportApp() {
  const [transactions, setTransactions] = useState(sampleTransactions);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [exportedImage, setExportedImage] = useState(null);
  const [exportedCSV, setExportedCSV] = useState(null);
  const [monthFilter, setMonthFilter] = useState(currentMonth);
  const [form, setForm] = useState({
    date: today,
    type: "pemasukan",
    category: "",
    description: "",
    amount: "",
    receiptItems: [{ ...emptyReceiptItem }],
  });

  const filteredTransactions = useMemo(() => {
    return transactions.filter((item) => String(item.date || "").startsWith(monthFilter));
  }, [transactions, monthFilter]);

  const receiptTotal = useMemo(() => getReceiptTotal(form.receiptItems || []), [form.receiptItems]);

  const summary = useMemo(() => {
    const pemasukan = filteredTransactions
      .filter((item) => item.type === "pemasukan")
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const pengeluaran = filteredTransactions
      .filter((item) => item.type === "pengeluaran")
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    return { pemasukan, pengeluaran, laba: pemasukan - pengeluaran };
  }, [filteredTransactions]);

  const maxChartValue = Math.max(summary.pemasukan, summary.pengeluaran, Math.abs(summary.laba), 1);

  const updateReceiptItem = (index, field, value) => {
    setForm((prev) => {
      const nextItems = [...(prev.receiptItems || [])];
      nextItems[index] = { ...nextItems[index], [field]: value };
      const nextTotal = getReceiptTotal(nextItems);
      return {
        ...prev,
        receiptItems: nextItems,
        amount: prev.type === "pengeluaran" ? nextTotal : prev.amount,
      };
    });
  };

  const addReceiptItem = () => {
    setForm((prev) => ({ ...prev, receiptItems: [...(prev.receiptItems || []), { ...emptyReceiptItem }] }));
  };

  const removeReceiptItem = (index) => {
    setForm((prev) => {
      const nextItems = (prev.receiptItems || []).filter((_, itemIndex) => itemIndex !== index);
      const safeItems = nextItems.length ? nextItems : [{ ...emptyReceiptItem }];
      const nextTotal = getReceiptTotal(safeItems);
      return {
        ...prev,
        receiptItems: safeItems,
        amount: prev.type === "pengeluaran" ? nextTotal : prev.amount,
      };
    });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const amount = form.type === "pengeluaran" ? receiptTotal : Number(form.amount);

    if (!form.date || !amount || amount < 1) {
      alert("Lengkapi semua data transaksi dengan benar.");
      return;
    }

    if (form.type === "pemasukan" && (!form.category.trim() || !form.description.trim())) {
      alert("Lengkapi data pemasukan.");
      return;
    }

    if (form.type === "pengeluaran") {
      const invalidReceipt = (form.receiptItems || []).some(
        (item) => !String(item.name || "").trim() || Number(item.qty) < 1 || Number(item.price) < 1
      );

      if (invalidReceipt) {
        alert("Lengkapi semua item nota pengeluaran.");
        return;
      }
    }

    const newTransaction = {
      id: Date.now(),
      date: form.date,
      type: form.type,
      category: form.type === "pemasukan" ? form.category.trim() : "Dana Keluar",
      description: form.type === "pemasukan" ? form.description.trim() : "Pengeluaran Barang",
      amount,
      receiptItems:
        form.type === "pengeluaran"
          ? form.receiptItems.map((item) => ({
              name: item.name.trim(),
              qty: Number(item.qty),
              price: Number(item.price),
            }))
          : [],
    };

    setTransactions((prev) => [newTransaction, ...prev]);
    if (form.type === "pengeluaran") setSelectedReceipt(newTransaction);
    setExportedImage(null);
    setExportedCSV(null);
    setForm({ date: today, type: "pemasukan", category: "", description: "", amount: "", receiptItems: [{ ...emptyReceiptItem }] });
  };

  const deleteTransaction = (id) => {
    setTransactions((prev) => prev.filter((item) => item.id !== id));
    if (selectedReceipt && selectedReceipt.id === id) {
      setSelectedReceipt(null);
      setExportedImage(null);
    }
    setExportedCSV(null);
  };

  const exportCSV = () => {
    try {
      const pengeluaran = filteredTransactions.filter((item) => item.type === "pengeluaran");

      if (pengeluaran.length === 0) {
        alert("Belum ada data pengeluaran untuk diekspor.");
        return;
      }

      const header = [
        "Tanggal",
        "Nama Barang / Kebutuhan",
        "Qty",
        "Harga Satuan",
        "Subtotal",
        "Total Nota",
      ];

      const rows = buildExpenseRows(pengeluaran);
      const csvContent = buildCSV(header, rows);
      const fileName = `rekap-pengeluaran-lpj-${monthFilter}.csv`;
      const csvWithBom = String.fromCharCode(65279) + csvContent;
      const blob = new Blob([csvWithBom], { type: "text/csv;charset=utf-8;" });
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = fileName;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);

      setExportedCSV({
        url: makeCSVDataUrl(csvContent),
        fileName,
        content: csvContent,
      });
    } catch (error) {
      console.error(error);
      alert("Export CSV gagal.");
    }
  };

  const exportReceiptJPG = () => {
    if (!selectedReceipt || typeof document === "undefined") return;

    const receiptItems = selectedReceipt.receiptItems || [];
    const receiptGrandTotal = getReceiptTotal(receiptItems);
    const rowsCount = Math.max(8, receiptItems.length);

    const scale = 3;
    const pageWidth = 1200;
    const pageHeight = 820 + rowsCount * 46;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    if (!ctx) {
      alert("Browser tidak mendukung export gambar.");
      return;
    }

    canvas.width = pageWidth * scale;
    canvas.height = pageHeight * scale;
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = false;

    const drawText = (text, x, y, options = {}) => {
      ctx.font = `${options.bold ? "bold " : ""}${options.size || 18}px Arial`;
      ctx.fillStyle = options.color || "#111827";
      ctx.textAlign = options.align || "left";
      ctx.fillText(String(text), x, y);
    };

    const drawLine = (x1, y1, x2, y2, width = 1.4) => {
      ctx.beginPath();
      ctx.lineWidth = width;
      ctx.strokeStyle = "#111827";
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, pageWidth, pageHeight);

    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, pageWidth - 72, pageHeight - 72);

    drawText("SMK AL-HIKAM", pageWidth / 2, 92, { size: 36, bold: true, align: "center" });
    drawText("SEKOLAH MENENGAH KEJURUAN", pageWidth / 2, 124, { size: 22, bold: true, align: "center" });
    drawText("Jl. raya sendang mulyo, PONPES sananul Falah,", pageWidth / 2, 156, { size: 19, align: "center" });
    drawText("sendang mulyo", pageWidth / 2, 184, { size: 19, align: "center" });

    drawText(`Tanggal Transaksi : ${selectedReceipt.date}`, 865, 128, { size: 18, bold: true });
    drawLine(865, 198, 1130, 198, 1.4);

    drawText("NOTA KONTAN NO.", 70, 258, { size: 20, bold: true });
    drawLine(275, 263, 735, 263, 1.4);
    drawText(`NOTA-${selectedReceipt.id}`, 295, 255, { size: 18 });

    const tableX = 70;
    const tableY = 305;
    const tableW = 1060;
    const rowH = 46;
    const colQty = 170;
    const colName = 650;
    const colPrice = 850;
    const colTotal = 1060;

    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(tableX, tableY, tableW, rowH * (rowsCount + 1));

    [tableX + colQty, tableX + colName, tableX + colPrice].forEach((x) => {
      drawLine(x, tableY, x, tableY + rowH * (rowsCount + 1), 1.2);
    });

    for (let i = 1; i <= rowsCount + 1; i++) {
      drawLine(tableX, tableY + rowH * i, tableX + tableW, tableY + rowH * i, 1.2);
    }

    drawText("Banyaknya", tableX + colQty / 2, tableY + 30, { size: 19, bold: true, align: "center" });
    drawText("NAMA BARANG", tableX + colQty + (colName - colQty) / 2, tableY + 30, { size: 19, bold: true, align: "center" });
    drawText("Harga", tableX + colName + (colPrice - colName) / 2, tableY + 30, { size: 19, bold: true, align: "center" });
    drawText("Jumlah", tableX + colPrice + (colTotal - colPrice) / 2, tableY + 30, { size: 19, bold: true, align: "center" });

    receiptItems.forEach((item, index) => {
      const subtotal = Number(item.qty || 0) * Number(item.price || 0);
      const y = tableY + rowH * (index + 1) + 30;

      drawText(item.qty || 0, tableX + colQty / 2, y, { size: 18, align: "center" });
      drawText(String(item.name || "-").toUpperCase(), tableX + colQty + 16, y, { size: 18 });
      drawText(formatRupiah(item.price), tableX + colPrice - 16, y, { size: 18, align: "right" });
      drawText(formatRupiah(subtotal), tableX + colTotal - 16, y, { size: 18, align: "right" });
    });

    const afterTableY = tableY + rowH * (rowsCount + 1);

    drawText("Tanda Terima,", 70, afterTableY + 55, { size: 18, bold: true });

    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(430, afterTableY + 36, 310, 90);
    drawText("Barang yang sudah dibeli", 585, afterTableY + 68, { size: 16, bold: true, align: "center" });
    drawText("tidak dapat dikembalikan /", 585, afterTableY + 92, { size: 16, bold: true, align: "center" });
    drawText("ditukar", 585, afterTableY + 116, { size: 16, bold: true, align: "center" });

    drawText("TOTAL Rp.", 835, afterTableY + 62, { size: 21, bold: true });
    ctx.strokeRect(980, afterTableY + 28, 150, 58);
    drawText(formatRupiah(selectedReceipt.amount || receiptGrandTotal), 1118, afterTableY + 65, { size: 19, bold: true, align: "right" });

    drawText("Hormat kami,", 1040, afterTableY + 150, { size: 18, align: "center" });
    drawLine(920, afterTableY + 235, 1130, afterTableY + 235, 1.4);
    drawText("SMK AL-HIKAM", 1025, afterTableY + 262, { size: 17, bold: true, align: "center" });

    const image = canvas.toDataURL("image/jpeg", 0.98);
    setExportedImage(image);
  };

  const selectedReceiptItems = selectedReceipt?.receiptItems || [];
  const selectedReceiptTotal = getReceiptTotal(selectedReceiptItems);

  return (
    <div className="min-h-screen bg-slate-100 p-4 text-slate-900 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between print:hidden">
          <div>
            <div className="mb-2 inline-block rounded-full bg-white px-3 py-1 text-sm shadow-sm">Aplikasi LPJ Sekolah</div>
            <h1 className="text-3xl font-bold md:text-5xl">Laporan LPJ Kegiatan Sekolah</h1>
            <p className="mt-2 max-w-2xl text-slate-600">Kelola dana kegiatan sekolah, buat bukti pengeluaran kegiatan, dan ekspor nota menjadi JPG.</p>
          </div>
          <div className="flex gap-2">
            <input className="rounded-xl border bg-white px-3 py-2" type="month" value={monthFilter} onChange={(event) => setMonthFilter(event.target.value)} />
            <button className="rounded-xl bg-slate-900 px-4 py-2 font-medium text-white" onClick={exportCSV}>Ekspor Rekap Pengeluaran</button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3 print:hidden">
          <SummaryCard title="Total Dana Masuk" value={summary.pemasukan} />
          <SummaryCard title="Total Dana Keluar" value={summary.pengeluaran} />
          <SummaryCard title="Saldo" value={summary.laba} highlight={summary.laba >= 0 ? "positif" : "negatif"} />
        </div>

        <div className="grid gap-6 lg:grid-cols-5 print:hidden">
          <div className="rounded-2xl bg-white p-5 shadow-sm lg:col-span-2">
            <h2 className="mb-4 text-xl font-semibold">Tambah Transaksi</h2>
            <form onSubmit={handleSubmit} className="space-y-3">
              <input className="w-full rounded-xl border px-3 py-2" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />

              <select className="w-full rounded-xl border px-3 py-2" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value, amount: event.target.value === "pengeluaran" ? receiptTotal : "" })}>
                <option value="pemasukan">Dana Masuk</option>
                <option value="pengeluaran">Dana Keluar + Nota</option>
              </select>

              {form.type === "pemasukan" && (
                <>
                  <input className="w-full rounded-xl border px-3 py-2" placeholder="Nama kegiatan / divisi" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
                  <input className="w-full rounded-xl border px-3 py-2" placeholder="Keperluan kegiatan" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
                </>
              )}

              {form.type === "pengeluaran" ? (
                <div className="rounded-2xl border bg-slate-50 p-3">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="font-semibold">Item Nota Dana Keluar</h3>
                    <button type="button" className="rounded-lg border bg-white px-3 py-1 text-sm" onClick={addReceiptItem}>+ Item</button>
                  </div>
                  <div className="space-y-2">
                    {(form.receiptItems || []).map((item, index) => (
                      <div key={index} className="grid gap-2 rounded-xl bg-white p-2 shadow-sm md:grid-cols-12">
                        <input className="rounded-lg border px-3 py-2 md:col-span-5" placeholder="Nama barang / kebutuhan" value={item.name} onChange={(event) => updateReceiptItem(index, "name", event.target.value)} />
                        <input className="rounded-lg border px-3 py-2 md:col-span-2" type="number" min="1" placeholder="Qty" value={item.qty} onChange={(event) => updateReceiptItem(index, "qty", event.target.value)} />
                        <input className="rounded-lg border px-3 py-2 md:col-span-4" type="number" min="1" placeholder="Harga satuan" value={item.price} onChange={(event) => updateReceiptItem(index, "price", event.target.value)} />
                        <button type="button" className="rounded-lg border px-3 py-2" onClick={() => removeReceiptItem(index)}>Hapus</button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 rounded-xl bg-white p-3 text-right font-bold">Total Nota: {formatRupiah(receiptTotal)}</div>
                </div>
              ) : (
                <input className="w-full rounded-xl border px-3 py-2" type="number" min="1" placeholder="Nominal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
              )}

              <button type="submit" className="w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white">Simpan Transaksi</button>
            </form>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm lg:col-span-3">
            <h2 className="mb-4 text-xl font-semibold">Grafik Bulanan</h2>
            <BarLabel label="Dana Masuk" value={summary.pemasukan} max={maxChartValue} />
            <BarLabel label="Dana Keluar" value={summary.pengeluaran} max={maxChartValue} />
            <BarLabel label="Saldo" value={summary.laba} max={maxChartValue} />
          </div>
        </div>

        {exportedCSV && (
          <div className="rounded-2xl bg-white p-5 shadow-sm print:hidden">
            <h2 className="mb-2 text-xl font-semibold">Rekap Pengeluaran Siap</h2>
            <p className="mb-4 text-sm text-slate-500">
              Klik Download CSV. Kalau download tidak jalan di browser ini, blok semua teks rekap di bawah lalu copy manual ke Excel.
            </p>

            <div className="mb-4 flex flex-wrap gap-2">
              <a
                href={exportedCSV.url}
                download={exportedCSV.fileName}
                className="inline-block rounded-xl bg-slate-900 px-4 py-2 font-medium text-white"
              >
                Download CSV
              </a>
            </div>

            <textarea
              readOnly
              value={exportedCSV.content}
              onFocus={(event) => event.target.select()}
              onClick={(event) => event.target.select()}
              className="h-48 w-full rounded-xl border bg-slate-50 p-3 font-mono text-xs"
            />
          </div>
        )}

        <div className="rounded-2xl bg-white p-5 shadow-sm print:hidden">
          <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <h2 className="text-xl font-semibold">Daftar Transaksi</h2>
            <p className="text-sm text-slate-500">{filteredTransactions.length} transaksi pada {monthFilter}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-separate border-spacing-y-2 text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="px-3 py-2">Tanggal</th>
                  <th className="px-3 py-2">Jenis</th>
                  <th className="px-3 py-2">Keterangan</th>
                  <th className="px-3 py-2 text-right">Nominal</th>
                  <th className="px-3 py-2 text-right">Nota</th>
                  <th className="px-3 py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((item) => (
                  <tr key={item.id} className="bg-slate-50">
                    <td className="rounded-l-xl px-3 py-3">{item.date}</td>
                    <td className="px-3 py-3 capitalize">{item.type === "pemasukan" ? "Dana Masuk" : "Dana Keluar"}</td>
                    <td className="px-3 py-3">{item.type === "pemasukan" ? `${item.category} - ${item.description}` : "Pengeluaran Barang"}</td>
                    <td className="px-3 py-3 text-right font-medium">{formatRupiah(item.amount)}</td>
                    <td className="px-3 py-3 text-right">
                      {item.type === "pengeluaran" ? (
                        <button className="rounded-lg border bg-white px-3 py-1" onClick={() => { setSelectedReceipt(item); setExportedImage(null); }}>Lihat Nota</button>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="rounded-r-xl px-3 py-3 text-right">
                      <button className="rounded-lg border bg-white px-3 py-1" onClick={() => deleteTransaction(item.id)}>Hapus</button>
                    </td>
                  </tr>
                ))}
                {filteredTransactions.length === 0 && (
                  <tr><td colSpan="6" className="rounded-xl bg-slate-50 px-3 py-8 text-center text-slate-500">Belum ada transaksi untuk bulan ini.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {exportedImage && (
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-xl font-semibold">Hasil Export JPG</h2>
            <img src={exportedImage} alt="Export Nota" className="mx-auto w-full max-w-5xl rounded-xl border bg-white" />
            <div className="mt-4">
              <button
                onClick={() => {
                  const newTab = window.open();
                  if (newTab) {
                    newTab.document.write(`
                      <html>
                        <head>
                          <title>Nota LPJ</title>
                        </head>
                        <body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;min-height:100vh;">
                          <img src="${exportedImage}" style="max-width:100%;height:auto;" />
                        </body>
                      </html>
                    `);
                    newTab.document.close();
                  }
                }}
                className="inline-block rounded-xl bg-slate-900 px-4 py-2 font-medium text-white"
              >
                Buka JPG
              </button>
            </div>
          </div>
        )}

        {selectedReceipt && (
          <div className="rounded-2xl bg-white p-6 shadow-sm print:shadow-none">
            <div className="mb-5 flex items-start justify-between gap-4 print:hidden">
              <div>
                <h2 className="text-xl font-semibold">Preview Bukti Pengeluaran LPJ</h2>
                <p className="text-sm text-slate-500">Klik Ekspor JPG untuk membuat gambar bukti pengeluaran.</p>
              </div>
              <button className="rounded-xl bg-slate-900 px-4 py-2 font-medium text-white" onClick={exportReceiptJPG}>Ekspor JPG</button>
            </div>

            <div className="mx-auto w-full max-w-4xl border border-black bg-white p-6 text-black shadow-sm print:shadow-none">
              <div className="relative border-b border-black pb-5 text-center">
                <h3 className="text-3xl font-black uppercase tracking-tight">SMK AL-HIKAM</h3>
                <p className="text-lg font-semibold uppercase">Sekolah Menengah Kejuruan</p>
                <p className="mt-2 text-base leading-relaxed">
                  Jl. raya sendang mulyo, PONPES sananul Falah,
                  <br />
                  sendang mulyo
                </p>

                <div className="absolute right-0 top-10 text-left text-sm">
                  <div className="font-medium">Tanggal Transaksi : {selectedReceipt.date}</div>
                  <div className="mt-12 h-6 w-56 border-b border-black" />
                </div>
              </div>

              <div className="mt-6 flex items-center gap-3 text-lg font-bold uppercase">
                <span>Nota Kontan No.</span>
                <div className="flex-1 border-b border-black pb-1 text-base font-medium">
                  NOTA-{selectedReceipt.id}
                </div>
              </div>

              <table className="mt-6 w-full border-collapse border border-black text-sm">
                <thead>
                  <tr>
                    <th className="border border-black p-2 text-center font-bold">Banyaknya</th>
                    <th className="border border-black p-2 text-center font-bold">Nama Barang</th>
                    <th className="border border-black p-2 text-center font-bold">Harga</th>
                    <th className="border border-black p-2 text-center font-bold">Jumlah</th>
                  </tr>
                </thead>

                <tbody>
                  {selectedReceiptItems.map((item, index) => (
                    <tr key={index}>
                      <td className="border border-black p-2 text-center">{item.qty}</td>
                      <td className="border border-black p-2 uppercase">{item.name}</td>
                      <td className="border border-black p-2 text-right">{formatRupiah(item.price)}</td>
                      <td className="border border-black p-2 text-right">
                        {formatRupiah(Number(item.qty || 0) * Number(item.price || 0))}
                      </td>
                    </tr>
                  ))}

                  {Array.from({ length: Math.max(0, 8 - selectedReceiptItems.length) }).map((_, index) => (
                    <tr key={`empty-${index}`}>
                      <td className="h-10 border border-black" />
                      <td className="border border-black" />
                      <td className="border border-black" />
                      <td className="border border-black" />
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-5 flex items-end justify-between gap-6 text-sm">
                <div>
                  <div className="mb-20">Tanda Terima,</div>
                  <div className="w-40 border-t border-black pt-2" />
                </div>

                <div className="border border-black px-5 py-3 text-center text-xs font-semibold leading-relaxed">
                  Barang yang sudah dibeli
                  <br />
                  tidak dapat dikembalikan /
                  <br />
                  ditukar
                </div>

                <div className="min-w-[240px]">
                  <div className="mb-3 flex items-center justify-between text-lg font-bold">
                    <span>TOTAL Rp.</span>
                    <span>{formatRupiah(selectedReceipt.amount || selectedReceiptTotal)}</span>
                  </div>

                  <div className="mt-16 text-right">
                    <div className="mb-20">Hormat kami,</div>
                    <div className="border-t border-black pt-2">SMK AL-HIKAM</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryCard({ title, value, highlight }) {
  const color = highlight === "negatif" ? "text-red-600" : highlight === "positif" ? "text-emerald-600" : "text-slate-900";
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{title}</p>
      <p className={`mt-2 text-2xl font-bold ${color}`}>{formatRupiah(value)}</p>
    </div>
  );
}

function BarLabel({ label, value, max }) {
  const width = Math.min(100, Math.abs(value / max) * 100);
  return (
    <div className="mb-5">
      <div className="mb-2 flex justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span>{formatRupiah(value)}</span>
      </div>
      <div className="h-4 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-slate-900" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
