'use client';

import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';

export function HostEarningsCalculator() {
  const [rate, setRate] = useState(6);
  const [share, setShare] = useState(60);
  const [util, setUtil] = useState(50);
  const [fee, setFee] = useState(15);
  const [reserve, setReserve] = useState(15);
  const [cost, setCost] = useState(0.6);

  function restoreDefaults() {
    setRate(6);
    setShare(60);
    setUtil(50);
    setFee(15);
    setReserve(15);
    setCost(0.6);
  }

  const hostPerMin = (rate * share) / 100;
  const paidMinutesPerHr = Math.round((60 * util) / 100);
  const hostPerOnlineHour = hostPerMin * paidMinutesPerHr;
  const netContribution = (rate * (100 - share - fee - reserve)) / 100 - cost;

  const formatMoney = (v: number) => `${v < 0 ? '−' : ''}₹${Math.abs(v).toFixed(2)}`;

  const sliders: Array<{
    key: string;
    label: string;
    min: number;
    max: number;
    step: number;
    value: number;
    setValue: (n: number) => void;
    display: string;
  }> = [
    { key: 'rate', label: 'Caller price per minute', min: 3, max: 20, step: 0.5, value: rate, setValue: setRate, display: formatMoney(rate) },
    { key: 'share', label: 'Host share of price', min: 35, max: 85, step: 1, value: share, setValue: setShare, display: `${share}%` },
    { key: 'util', label: 'Paid time per online hour (%)', min: 0, max: 100, step: 5, value: util, setValue: setUtil, display: `${util}%` },
    { key: 'fee', label: 'Payment / store cost (%)', min: 0, max: 35, step: 0.5, value: fee, setValue: setFee, display: `${fee}%` },
    { key: 'reserve', label: 'Tax reserve (%)', min: 0, max: 25, step: 1, value: reserve, setValue: setReserve, display: `${reserve}%` },
    { key: 'cost', label: 'Relay & safety cost per min', min: 0, max: 3, step: 0.05, value: cost, setValue: setCost, display: formatMoney(cost) },
  ];

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold tracking-tight text-[#242035]">Earnings & Margin Estimator</h3>
          <p className="text-xs text-[#706b80]">Planning simulation only — does not change live platform pricing.</p>
        </div>
        <button
          type="button"
          onClick={restoreDefaults}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#f0edff] px-3 py-1.5 text-xs font-bold text-[#5833c6]"
        >
          <RefreshCw className="h-3 w-3" />
          Reset
        </button>
      </div>

      <div className="hero-banner rounded-[24px] p-5 text-white">
        <p className="text-xs font-medium text-[#efeaff]">Host earnings per online hour</p>
        <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">{formatMoney(hostPerOnlineHour)}</p>
        <p className="mt-1 text-xs text-[#efeaff] tabular-nums">
          {formatMoney(hostPerMin)}/min × {paidMinutesPerHr} paid minutes
        </p>
        <div className="my-3 h-px bg-white/20" />
        <p className="text-sm font-bold tabular-nums">
          Platform contribution · {formatMoney(Math.abs(netContribution) < 0.0001 ? 0 : netContribution)}/paid min
        </p>
        <p className="mt-0.5 text-[11px] text-[#efeaff]">
          {netContribution < 0.005
            ? 'No headroom for fixed costs at this price and cost mix.'
            : 'Before fixed server/marketing costs and GST adjustments.'}
        </p>
      </div>

      <div className="space-y-3.5 rounded-[21px] border border-[#e7e4ed] bg-white p-5">
        {sliders.map((s) => (
          <label key={s.key} className="block space-y-1.5">
            <span className="flex items-center justify-between text-xs font-bold text-[#242035]">
              <span>{s.label}</span>
              <span className="text-[#6845d7] tabular-nums">{s.display}</span>
            </span>
            <input
              type="range"
              min={s.min}
              max={s.max}
              step={s.step}
              value={s.value}
              onChange={(e) => s.setValue(Number(e.target.value))}
              className="block w-full accent-[#6845d7]"
            />
          </label>
        ))}
      </div>
    </section>
  );
}
