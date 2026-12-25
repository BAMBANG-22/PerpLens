export function GuideView() {
  const regimes = [
    {
      name: 'Strong Trend (ADX ≥ 25)',
      method: 'VWAP & EMA Pullback Continuation',
      when: 'Struktur searah, Bollinger melebar, OI naik mengikuti harga.',
      avoid: 'Hindari counter-trend hanya karena RSI tinggi/rendah.',
    },
    {
      name: 'Squeeze (BBW ≤ P25)',
      method: 'Volatility Squeeze Breakout',
      when: 'Range menyempit rapat, OI menumpuk. Tunggu close tegas di luar band dengan RVOL ≥ 1.5x.',
      avoid: 'Hindari entry sebelum candle close di luar range.',
    },
    {
      name: 'Ranging / Chop (ADX < 25)',
      method: 'Liquidity Sweep Reversal',
      when: 'Harga bolak-balik di sekitar VWAP. Pantau wick yang menyapu High/Low lokal lalu kembali.',
      avoid: 'Hindari kejar breakout di tengah range.',
    },
    {
      name: 'Overcrowded Leverage',
      method: 'Flush / Squeeze Setup',
      when: 'Funding ekstrem (≥ ±0.045%) menandakan posisi crowd berat sebelah.',
      avoid: 'Hindari FOMO leverage tinggi searah crowd.',
    },
  ];

  return (
    <div className="min-h-[calc(100vh-92px)] bg-[#11100F] px-3 py-4 sm:px-5">
      <div className="mx-auto max-w-5xl rounded-lg border border-[#2A2622] bg-[#181614] px-6 py-8">
        <div className="border-b border-[#2A2622] pb-5">
          <h1 className="text-lg font-semibold text-[#ECE7E1]">
            Panduan Transisi Gold (MT5) ke Crypto Futures
          </h1>
          <p className="mt-1.5 text-xs text-[#A19990]">
            Referensi singkat logika filter, orderbook bid/ask, dan batasan data gratis di PerpLens.
          </p>
        </div>

        <section className="mt-6">
          <h2 className="text-xs font-semibold text-[#D9A85B]">Pencocokan Regime &amp; Metode</h2>
          <div className="mt-3 divide-y divide-[#2A2622] border-y border-[#2A2622]">
            {regimes.map((item) => (
              <div key={item.name} className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-3 sm:gap-6">
                <div>
                  <div className="text-xs font-medium text-[#ECE7E1]">{item.name}</div>
                  <div className="mt-0.5 text-[11.5px] text-[#47A87B]">{item.method}</div>
                </div>
                <p className="text-xs leading-relaxed text-[#A19990]">{item.when}</p>
                <p className="text-xs leading-relaxed text-[#D9A85B]">{item.avoid}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold text-[#D9A85B]">Bid/Ask vs Spoofing</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#A19990]">
              Tembok limit order dapat dibatalkan kapan saja. Pastikan validasi selalu digabung dengan Taker Delta dan perubahan Open Interest.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-[#D9A85B]">Ukuran Posisi Adaptif ATR</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#A19990]">
              Wick 1%–4% lazim terjadi pada altcoin kecil. Gunakan kalkulator 1.15× ATR di panel kanan Terminal agar ukuran notional sebanding dengan batas risiko.
            </p>
          </div>
        </section>

        <section className="mt-8 border-t border-[#2A2622] pt-5">
          <h2 className="text-xs font-semibold text-[#D9A85B]">Batasan Data</h2>
          <ul className="mt-2.5 space-y-1.5 text-xs text-[#A19990]">
            <li>• Harga, OHLCV, Open Interest, Funding Rate, dan Orderbook berasal dari API publik Binance USDT-M Futures.</li>
            <li>• Market Cap berasal dari CoinGecko API (bila kena rate limit, tabel tetap berjalan normal tanpa nilai palsu).</li>
            <li>• Orderbook menggunakan snapshot berkala REST API; riset narasi berjalan on-demand melalui pencarian web terbaru.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
