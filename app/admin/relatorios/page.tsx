'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { supabase } from '@/lib/supabase';
import { Ticket, Client, Machine, getTicketEquipmentDisplay } from '@/lib/types';
import { generateQrDataUrl } from '@/lib/qr';
import {
  FileText,
  Printer,
  Building2,
  Calendar,
  Clock,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  Wrench,
  Phone,
  X,
  Filter,
  QrCode,
  ExternalLink,
  Copy,
  Check,
  Download,
  Sparkles,
  Layers,
  ArrowRight
} from 'lucide-react';

export default function RelatoriosPage() {
  const [activeTab, setActiveTab] = useState<'qrcodes' | 'relatorio'>('relatorio');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [selectedClient, setSelectedClient] = useState<string>('todos');
  const [filterTime, setFilterTime] = useState<string>('todos');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Seleção e Impressão de Laudo Individual
  const [selectedTicketForPrint, setSelectedTicketForPrint] = useState<Ticket | null>(null);
  const [previewTicket, setPreviewTicket] = useState<Ticket | null>(null);
  const [singleTicketSelectId, setSingleTicketSelectId] = useState<string>('');

  // QR Codes Map for each client visit page
  const [clientQrMap, setClientQrMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [senhaVisita, setSenhaVisita] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await fetch('/api/visita-auth', { headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json().catch(() => ({}));
      setSenhaVisita(json?.senha ?? null);
    })().catch(() => {});
  }, []);

  // Print Mode: 'relatorio' | 'qrcode-single' | 'qrcode-all' | 'laudo-single'
  const [printMode, setPrintMode] = useState<'relatorio' | 'qrcode-single' | 'qrcode-all' | 'laudo-single'>('relatorio');
  const [printingClient, setPrintingClient] = useState<Client | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const { data: clientsData } = await supabase.from('clients').select('*').order('name');
        if (clientsData) {
          setClients(clientsData);

          // Generate QR codes for all clients pointing to /visita/[slug]
          const origin = 'https://fazendoesporte.com.br';
          const qrs: Record<string, string> = {};
          for (const c of clientsData) {
            const visitUrl = `${origin}/visita/${c.slug}`;
            qrs[c.id] = await generateQrDataUrl(visitUrl);
          }
          setClientQrMap(qrs);
        }

        const { data: machinesData } = await supabase.from('machines').select('*');
        if (machinesData) {
          setMachines(machinesData);
        }

        // Query explícita com fallback resiliente para nunca travar
        const { data: ticketsData, error: ticketsErr } = await supabase
          .from('tickets')
          .select('id, ticket_number, client_id, machine_id, status, requester_name, requester_phone, description, photo_url, sla_hours, sla_deadline, started_at, completed_at, resolution_notes, created_at, client:clients(*), machine:machines(*)')
          .order('created_at', { ascending: false });

        if (ticketsErr) {
          console.warn('Fallback query para relatórios:', ticketsErr);
          const { data: directTickets } = await supabase
            .from('tickets')
            .select('*')
            .order('created_at', { ascending: false });
          if (directTickets && clientsData) {
            setTickets(directTickets.map((t: any) => ({
              ...t,
              client: clientsData.find(c => c.id === t.client_id) || t.client
            })) as any);
          }
        } else if (ticketsData) {
          setTickets(ticketsData as any);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const currentClient = clients.find(c => c.id === selectedClient);

  // Filter tickets by Client & Time
  const clientTickets = tickets.filter(t => {
    if (selectedClient !== 'todos' && t.client_id !== selectedClient) {
      return false;
    }

    if (filterTime !== 'todos') {
      const ticketTime = new Date(t.created_at).getTime();
      const now = Date.now();
      const diffMs = now - ticketTime;

      if (filterTime === '24h' && diffMs > 24 * 60 * 60 * 1000) return false;
      if (filterTime === 'hoje') {
        const ticketDate = new Date(t.created_at).toDateString();
        if (ticketDate !== new Date().toDateString()) return false;
      }
      if (filterTime === '7d' && diffMs > 7 * 24 * 60 * 60 * 1000) return false;
      if (filterTime === '30d' && diffMs > 30 * 24 * 60 * 60 * 1000) return false;
      if (filterTime === 'personalizado') {
        const ticketDate = new Date(t.created_at);
        if (customStartDate && ticketDate < new Date(`${customStartDate}T00:00:00`)) return false;
        if (customEndDate && ticketDate > new Date(`${customEndDate}T23:59:59`)) return false;
      }
    }

    return true;
  });

  const resolvedTickets = clientTickets.filter(t => t.status === 'feito');

  // Resumo enxuto para a tabela na tela (texto completo aparece ao clicar em Ver ou Imprimir)
  const getShortTicketSummary = (desc?: string | null): { title: string; snippet: string } => {
    const raw = (desc || '').trim();
    if (!raw) return { title: 'Atendimento Técnico', snippet: '' };

    const headerMatch = raw.match(/\[VISITA TÉCNICA PRESENCIAL\s*-\s*([^\]]+)\]/i);
    const servicesMatch = raw.match(/Relatório dos Serviços Executados:\s*([\s\S]*)/i);

    if (headerMatch) {
      const tipo = headerMatch[1].trim();
      const tipoFormatado = tipo.charAt(0).toUpperCase() + tipo.slice(1).toLowerCase();
      const body = (servicesMatch ? servicesMatch[1] : '')
        .replace(/\s+/g, ' ')
        .trim();
      const snippet = body.length > 65 ? `${body.slice(0, 65)}...` : body;
      return { title: tipoFormatado, snippet };
    }

    const singleLine = raw.replace(/\s+/g, ' ');
    return {
      title: 'Chamado QR Code',
      snippet: singleLine.length > 75 ? `${singleLine.slice(0, 75)}...` : singleLine
    };
  };

  const getTimeFilterLabel = () => {
    if (filterTime === '24h') return 'Últimas 24 Horas';
    if (filterTime === 'hoje') return 'Hoje';
    if (filterTime === '7d') return 'Últimos 7 Dias';
    if (filterTime === '30d') return 'Últimos 30 Dias (Mês)';
    if (filterTime === 'personalizado') {
      if (customStartDate && customEndDate) {
        return `${new Date(`${customStartDate}T00:00:00`).toLocaleDateString('pt-BR')} até ${new Date(`${customEndDate}T00:00:00`).toLocaleDateString('pt-BR')}`;
      }
      if (customStartDate) return `A partir de ${new Date(`${customStartDate}T00:00:00`).toLocaleDateString('pt-BR')}`;
      if (customEndDate) return `Até ${new Date(`${customEndDate}T00:00:00`).toLocaleDateString('pt-BR')}`;
      return 'Período Personalizado';
    }
    return 'Histórico Completo';
  };

  const handlePrintReport = () => {
    setPrintMode('relatorio');
    setSelectedTicketForPrint(null);
    setPrintingClient(null);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const handlePrintSingleTicket = (ticket: Ticket) => {
    setSelectedTicketForPrint(ticket);
    setPrintingClient(ticket.client || null);
    setPrintMode('laudo-single');
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const handlePrintClientQr = (c: Client) => {
    setPrintMode('qrcode-single');
    setPrintingClient(c);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const handlePrintAllQrs = () => {
    setPrintMode('qrcode-all');
    setPrintingClient(null);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const handleCopyLink = (clientSlug: string, clientId: string) => {
    const origin = 'https://fazendoesporte.com.br';
    const url = `${origin}/visita/${clientSlug}`;
    navigator.clipboard.writeText(url);
    setCopiedId(clientId);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleDownloadQr = (clientName: string, qrDataUrl: string) => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `QRCode_Visita_${clientName.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const clientsToDisplay = selectedClient === 'todos'
    ? clients
    : clients.filter(c => c.id === selectedClient);

  return (
    <div>
      {/* NO-PRINT HEADER & NAVIGATION */}
      <div className="no-print mb-6 space-y-4">
        {/* TOP BRAND BAR */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-6 h-6 text-purple-700" />
                <h1 className="text-xl md:text-2xl font-black text-slate-900">
                  Relatórios Executivos & Visita Técnica
                </h1>
                <span className="text-xs bg-purple-100 text-purple-700 font-bold px-2.5 py-1 rounded-full border border-purple-200">
                  SLA 48h
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Gere QR Codes de check-in para o Leandro registrar visitas presenciais e emita relatórios oficiais de prestação de contas.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="https://wa.me/5521999995359"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1.5 transition-all"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                WhatsApp: (21) 99999-5359
              </a>

              {activeTab === 'qrcodes' ? (
                <button
                  onClick={handlePrintAllQrs}
                  className="bg-gradient-to-r from-orange-500 to-purple-600 hover:from-orange-600 hover:to-purple-700 text-white font-black text-xs px-4 py-2.5 rounded-xl shadow-md flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Imprimir Todos os QR Codes
                </button>
              ) : (
                <button
                  onClick={handlePrintReport}
                  className="bg-gradient-to-r from-orange-500 to-purple-600 hover:from-orange-600 hover:to-purple-700 text-white font-black text-xs px-4 py-2.5 rounded-xl shadow-md flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Imprimir Relatório Executivo (PDF)
                </button>
              )}
            </div>
          </div>

          {/* TAB BUTTONS */}
          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100">
            <button
              onClick={() => setActiveTab('qrcodes')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'qrcodes'
                  ? 'bg-purple-900 text-white shadow-md shadow-purple-900/20'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <QrCode className="w-4 h-4 text-orange-400" />
              <span>QR Code de Visita Técnica por Cliente</span>
              <span className="bg-orange-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black">
                Novo
              </span>
            </button>

            <button
              onClick={() => setActiveTab('relatorio')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'relatorio'
                  ? 'bg-purple-900 text-white shadow-md shadow-purple-900/20'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <FileText className="w-4 h-4 text-purple-300" />
              <span>Laudo & Prestação de Contas (SLA 48h)</span>
            </button>
          </div>
        </div>

        {/* CLIENT FILTER BAR (APPLIES TO BOTH TABS) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* CLIENT SELECT */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <Building2 className="w-4 h-4 text-purple-600 flex-shrink-0" />
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Cliente:
              </label>
              <select
                value={selectedClient}
                onChange={(e) => setSelectedClient(e.target.value)}
                className="bg-transparent text-xs font-black text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="todos">🏢 Todos os Clientes</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* TIME FILTER (ACTIVE ON RELATÓRIO TAB) */}
            {activeTab === 'relatorio' && (
              <>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                  <Clock className="w-4 h-4 text-orange-500 flex-shrink-0" />
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Período:
                  </label>
                  <select
                    value={filterTime}
                    onChange={(e) => setFilterTime(e.target.value)}
                    className="bg-transparent text-xs font-black text-slate-900 focus:outline-none cursor-pointer"
                  >
                    <option value="todos">⏱️ Todos os Períodos</option>
                    <option value="24h">Últimas 24 Horas</option>
                    <option value="hoje">Hoje</option>
                    <option value="7d">Últimos 7 Dias</option>
                    <option value="30d">Últimos 30 Dias (Mês)</option>
                    <option value="personalizado">📅 Tempo Personalizado (Datas)...</option>
                  </select>
                </div>

                {filterTime === 'personalizado' && (
                  <div className="flex items-center gap-2 bg-orange-50/90 border border-orange-300 rounded-xl px-3 py-1 shadow-xs">
                    <Calendar className="w-3.5 h-3.5 text-orange-600 flex-shrink-0" />
                    <div className="flex items-center gap-2 text-xs">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-extrabold text-orange-900 uppercase">De:</span>
                        <input
                          type="date"
                          value={customStartDate}
                          onChange={(e) => setCustomStartDate(e.target.value)}
                          className="bg-white border border-orange-200 rounded-lg px-2 py-0.5 text-xs text-slate-900 font-semibold focus:outline-none shadow-2xs"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-extrabold text-orange-900 uppercase">Até:</span>
                        <input
                          type="date"
                          value={customEndDate}
                          onChange={(e) => setCustomEndDate(e.target.value)}
                          className="bg-white border border-orange-200 rounded-lg px-2 py-0.5 text-xs text-slate-900 font-semibold focus:outline-none shadow-2xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="text-xs text-slate-500">
            {activeTab === 'qrcodes' ? (
              <span>Exibindo: <strong className="text-slate-900 font-black">{clientsToDisplay.length}</strong> condomínio(s)</span>
            ) : (
              <span>Filtrado: <strong className="text-slate-900 font-black">{clientTickets.length}</strong> registro(s)</span>
            )}
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* SCREEN VIEW - TAB 1: QR CODES DE VISITA TÉCNICA              */}
      {/* ============================================================ */}
      {activeTab === 'qrcodes' && (
        <div className="no-print space-y-6">
          {/* INFORMATIVE BANNER */}
          <div className="bg-gradient-to-r from-purple-950 via-slate-900 to-purple-900 border border-purple-500/30 rounded-2xl p-5 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-orange-500/20 border border-orange-500/40 text-orange-400 flex items-center justify-center flex-shrink-0">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-orange-400 bg-orange-500/10 px-2 py-0.5 rounded border border-orange-500/20 inline-block mb-1">
                  Fluxo Operacional de Campo
                </span>
                <h2 className="text-base font-black text-white">
                  QR Code de Check-in & Relatório por Cliente
                </h2>
                <p className="text-xs text-slate-300 mt-0.5 max-w-2xl leading-relaxed">
                  Imprima o QR Code do condomínio e fixe no quadro da academia ou leve consigo. Quando o <strong>Leandro</strong> chegar no cliente, ele lê o código com o celular: a página já abre com o nome do cliente pré-identificado para ele preencher o horário e a descrição técnica do que foi realizado.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={handlePrintAllQrs}
                className="bg-white hover:bg-slate-100 text-purple-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-md flex items-center gap-2 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4 text-purple-700" />
                Imprimir Todos
              </button>
            </div>
          </div>

          {/* CLIENTS QR CARDS GRID */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {clientsToDisplay.map((c) => {
              const qrUrl = clientQrMap[c.id];
              const clientMachinesCount = machines.filter(m => m.client_id === c.id).length;
              const origin = 'https://fazendoesporte.com.br';
              const visitUrl = `${origin}/visita/${c.slug}`;

              return (
                <div
                  key={c.id}
                  className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                >
                  {/* CARD HEADER */}
                  <div>
                    <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 bg-purple-50 text-purple-700 border border-purple-200 rounded-2xl flex items-center justify-center font-black">
                          <Building2 className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="text-[11px] font-bold uppercase text-purple-700 tracking-wider">
                            Condomínio / Cliente Parceiro
                          </div>
                          <h3 className="text-lg font-black text-slate-900 leading-tight">
                            {c.name}
                          </h3>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {clientMachinesCount} aparelhos monitorados &middot; SLA 48h
                          </div>
                        </div>
                      </div>

                      <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2.5 py-1 rounded-full border border-emerald-200">
                        Ativo
                      </span>
                    </div>

                    {/* QR CODE DISPLAY BOX */}
                    <div className="my-5 flex flex-col sm:flex-row items-center gap-6 bg-slate-50 border border-slate-200/80 rounded-2xl p-4">
                      {qrUrl ? (
                        <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex-shrink-0">
                          <img
                            src={qrUrl}
                            alt={`QR Code ${c.name}`}
                            className="w-36 h-36 object-contain"
                          />
                        </div>
                      ) : (
                        <div className="w-36 h-36 bg-slate-200 rounded-2xl animate-pulse flex items-center justify-center">
                          <QrCode className="w-8 h-8 text-slate-400" />
                        </div>
                      )}

                      <div className="flex-1 space-y-2 text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Link de Check-in Técnico:
                          </span>
                          <span className="font-mono text-purple-900 font-bold text-xs break-all">
                            https://fazendoesporte.com.br/visita/{c.slug}
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Senha do Técnico:
                          </span>
                          <span className="font-mono bg-amber-50 text-amber-900 border border-amber-200 font-black text-sm px-2 py-0.5 rounded-lg inline-block">
                            {senhaVisita ?? 'carregando...'}
                          </span>
                        </div>

                        <div className="text-slate-600 leading-relaxed text-[11px]">
                          Ao ler esse QR Code, a página identifica automaticamente o <strong>{c.name}</strong>, permitindo registrar a hora de chegada e o laudo dos serviços executados. Protegido pela senha do técnico.
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopyLink(c.slug, c.id)}
                            className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all shadow-2xs"
                          >
                            {copiedId === c.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700">Link Copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-slate-500" />
                                <span>Copiar Link</span>
                              </>
                            )}
                          </button>

                          <a
                            href={visitUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-[11px] font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-purple-600" />
                            <span>Testar Página</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => handleDownloadQr(c.name, qrUrl)}
                            className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all shadow-2xs"
                            title="Baixar imagem do QR Code"
                          >
                            <Download className="w-3.5 h-3.5 text-slate-500" />
                            <span>PNG</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* CARD ACTIONS */}
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => handlePrintClientQr(c)}
                      className="w-full bg-gradient-to-r from-orange-500 to-purple-600 hover:from-orange-600 hover:to-purple-700 text-white font-extrabold text-xs py-3 px-4 rounded-xl shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      Imprimir QR Code de Visita ({c.name})
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SCREEN VIEW - TAB 2: LAUDO & PRESTAÇÃO DE CONTAS             */}
      {/* ============================================================ */}
      {activeTab === 'relatorio' && (
        <div className={`bg-white rounded-2xl border border-slate-200 p-8 shadow-sm print:p-0 print:border-none print:shadow-none ${printMode !== 'relatorio' ? 'print:hidden' : ''}`}>
          {/* REPORT HEADER */}
          <div className="border-b-2 border-purple-900 pb-6 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-white rounded-xl border border-slate-200 p-1 flex items-center justify-center shadow-xs">
                <img src="/logo.png" alt="Logo Fazendo Esporte" className="w-12 h-12 object-contain" />
              </div>
              <div>
                <div className="text-xs font-black uppercase text-purple-900 tracking-wider">
                  SFE - SERVIÇOS FAZENDO ESPORTE
                </div>
                <h2 className="text-2xl font-black text-slate-900">
                  FAZENDO ESPORTE
                </h2>
                <p className="text-xs text-slate-500">
                  Relatório Técnico de Manutenção &middot; SLA Operacional de 48 Horas
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200 sm:bg-transparent sm:p-0 sm:border-none">
              <div>Cliente: <strong className="text-purple-900 font-bold">{currentClient?.name || 'Todos os Clientes'}</strong></div>
              <div>Período Analisado: <strong className="text-orange-600 font-bold">{getTimeFilterLabel()}</strong></div>
              <div>Data de Emissão: <strong>{new Date().toLocaleDateString('pt-BR')}</strong></div>
              <div>Responsável Técnico: <strong className="text-slate-900">Leandro Amélio</strong></div>
              <div>WhatsApp / Contato: <strong className="text-emerald-700 font-bold text-sm">(21) 99999-5359</strong></div>
            </div>
          </div>

          {/* METRICS CARDS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-purple-50/60 border border-purple-200 p-4 rounded-xl text-center">
              <div className="text-2xl font-black text-purple-950">
                {selectedClient === 'todos' ? machines.length : machines.filter(m => m.client_id === selectedClient).length}
              </div>
              <div className="text-[11px] font-bold text-purple-700 uppercase mt-1">Máquinas Monitoradas</div>
            </div>

            <div className="bg-orange-50/60 border border-orange-200 p-4 rounded-xl text-center">
              <div className="text-2xl font-black text-orange-950">{clientTickets.length}</div>
              <div className="text-[11px] font-bold text-orange-700 uppercase mt-1">Atendimentos no Período</div>
            </div>

            <div className="bg-emerald-50/60 border border-emerald-200 p-4 rounded-xl text-center">
              <div className="text-2xl font-black text-emerald-950">{resolvedTickets.length}</div>
              <div className="text-[11px] font-bold text-emerald-700 uppercase mt-1">Atendimentos Concluídos</div>
            </div>

            <div className="bg-blue-50/60 border border-blue-200 p-4 rounded-xl text-center">
              <div className="text-2xl font-black text-blue-950">100%</div>
              <div className="text-[11px] font-bold text-blue-700 uppercase mt-1">Cumprimento de SLA (48h)</div>
            </div>
          </div>

          {/* EXECUTIVE SUMMARY */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6 text-xs text-slate-700 leading-relaxed">
            <h3 className="font-bold text-slate-900 mb-1 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Parecer Técnico de Manutenção Preventiva & Corretiva:
            </h3>
            <p>
              O parque de máquinas do <strong>{currentClient?.name || 'Cliente'}</strong> está operando sob a gestão e monitoramento contínuo da Fazendo Esporte.
              Todos os chamados recebidos pelo sistema de QR Code são acolhidos em tempo real com prazo máximo de atendimento de 48 horas úteis.
              As manutenções preventivas de cabos de aço, rolamentos, alinhamento de lonas de esteiras e lubrificação mantêm os equipamentos em perfeita segurança para os moradores e alunos.
            </p>
            <div className="mt-2 text-[11px] text-slate-500 font-semibold">
              Central de Suporte Técnico Presencial: Leandro Amélio &middot; (21) 99999-5359 &middot; Fazendo Esporte
            </div>
          </div>

          {/* SELETOR RÁPIDO DE LAUDO INDIVIDUAL PARA O LEANDRO */}
          <div className="no-print bg-gradient-to-r from-purple-50 via-slate-50 to-orange-50 border border-purple-200 rounded-2xl p-4 mb-5 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-900 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                <FileText className="w-5 h-5 text-orange-400" />
              </div>
              <div>
                <strong className="text-xs font-black text-slate-900 block">
                  Escolher Relatório / Laudo Individual para Imprimir:
                </strong>
                <span className="text-[11px] text-slate-500">
                  O Leandro pode escolher qualquer atendimento avulso para emitir o Laudo Técnico individual em 1 página
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={singleTicketSelectId}
                onChange={(e) => setSingleTicketSelectId(e.target.value)}
                className="bg-white border border-purple-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs max-w-xs"
              >
                <option value="">-- Selecione o chamado para imprimir --</option>
                {clientTickets.map((t, idx) => {
                  const equip = getTicketEquipmentDisplay(t);
                  return (
                    <option key={t.id} value={t.id}>
                      #{t.ticket_number || idx + 1} - {t.client?.name} ({equip.name})
                    </option>
                  );
                })}
              </select>

              <button
                type="button"
                disabled={!singleTicketSelectId}
                onClick={() => {
                  const t = clientTickets.find(item => item.id === singleTicketSelectId);
                  if (t) handlePrintSingleTicket(t);
                }}
                className={`text-xs font-black px-4 py-2 rounded-xl flex items-center gap-1.5 transition-all shadow-sm ${
                  singleTicketSelectId
                    ? 'bg-purple-900 hover:bg-purple-800 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Printer className="w-3.5 h-3.5 text-orange-400" />
                <span>Imprimir Este Laudo</span>
              </button>
            </div>
          </div>

          {/* DETAILED TICKETS TABLE HEADER + INLINE CLIENT FILTER */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide flex items-center gap-2">
              <Wrench className="w-4 h-4 text-purple-700" />
              Histórico de Chamados & Intervenções ({getTimeFilterLabel()})
            </h3>

            {/* FILTRO RÁPIDO DE CLIENTES DIRETO NA TABELA */}
            <div className="no-print flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 bg-purple-50 border border-purple-200 rounded-xl px-3 py-1.5">
                <Filter className="w-3.5 h-3.5 text-purple-700 flex-shrink-0" />
                <label className="text-[10px] font-black text-purple-800 uppercase tracking-wider">
                  Filtrar Cliente:
                </label>
                <select
                  value={selectedClient}
                  onChange={(e) => {
                    setSelectedClient(e.target.value);
                    setSingleTicketSelectId('');
                  }}
                  className="bg-transparent text-xs font-black text-slate-900 focus:outline-none cursor-pointer"
                >
                  <option value="todos">🏢 Todos os Clientes ({tickets.length})</option>
                  {clients.map((c) => {
                    const count = tickets.filter(t => t.client_id === c.id).length;
                    return (
                      <option key={c.id} value={c.id}>
                        {c.name} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedClient !== 'todos' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClient('todos');
                    setSingleTicketSelectId('');
                  }}
                  className="text-[11px] font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition-all cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Limpar</span>
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl mb-6">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white font-bold text-[11px] uppercase">
                  <th className="p-3">#</th>
                  <th className="p-3">Cliente</th>
                  <th className="p-3">Equipamento</th>
                  <th className="p-3">Código</th>
                  <th className="p-3">Tipo / Resumo</th>
                  <th className="p-3">Responsável</th>
                  <th className="p-3">Data</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right print:hidden">Ação / Imprimir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {clientTickets.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-6 text-center text-slate-400">
                      Nenhum chamado ou visita registrada para este cliente no período selecionado.
                    </td>
                  </tr>
                ) : (
                  clientTickets.map((t, idx) => {
                    const equip = getTicketEquipmentDisplay(t);
                    const summary = getShortTicketSummary(t.description);
                    return (
                    <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 font-mono font-bold text-slate-500 whitespace-nowrap">#{t.ticket_number || idx + 1}</td>
                      <td className="p-3">
                        <span className="font-bold text-purple-900 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-purple-600 flex-shrink-0 print:hidden" />
                          <span>{t.client?.name || 'Cliente'}</span>
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-slate-900">{equip.name}</td>
                      <td className="p-3 font-mono text-[11px] font-bold text-purple-700 whitespace-nowrap">{equip.code}</td>
                      <td className="p-3 text-slate-600 max-w-xs">
                        {/* Versão enxuta na tela */}
                        <div className="print:hidden">
                          <div className="font-bold text-slate-800 text-[11px]">{summary.title}</div>
                          {summary.snippet && (
                            <div className="text-[11px] text-slate-500 truncate max-w-[220px]" title="Clique em Ver ou Imprimir Laudo para ler completo">
                              {summary.snippet}
                            </div>
                          )}
                        </div>
                        {/* Versão completa somente ao imprimir relatório consolidado */}
                        <div className="hidden print:block whitespace-pre-wrap">{t.description}</div>
                      </td>
                      <td className="p-3 text-slate-600">{t.requester_name}</td>
                      <td className="p-3 text-slate-500 whitespace-nowrap">{new Date(t.created_at).toLocaleDateString('pt-BR')}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          t.status === 'feito' 
                            ? 'bg-emerald-100 text-emerald-800' 
                            : t.status === 'fazendo'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-orange-100 text-orange-800'
                        }`}>
                          {t.status === 'feito' ? 'Concluído' : t.status === 'fazendo' ? 'Em Andamento' : 'A Fazer'}
                        </span>
                      </td>
                      <td className="p-3 text-right print:hidden">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePrintSingleTicket(t)}
                            title="Imprimir Laudo Técnico Individual deste chamado"
                            className="bg-purple-900 hover:bg-purple-800 text-white px-2.5 py-1.5 rounded-lg font-black text-[10px] flex items-center gap-1 transition-all cursor-pointer shadow-2xs whitespace-nowrap"
                          >
                            <Printer className="w-3 h-3 text-orange-400" />
                            <span>Imprimir Laudo</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewTicket(t)}
                            title="Visualizar laudo completo na tela"
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1.5 rounded-lg font-bold text-[10px] flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                          >
                            <ExternalLink className="w-3 h-3 text-slate-500" />
                            <span>Ver</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* SIGNATURES BLOCK */}
          <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 gap-12 text-center text-xs">
            <div>
              <div className="border-t border-slate-800 w-48 mx-auto mb-2" />
              <strong className="text-slate-900 block text-sm">Leandro Amélio</strong>
              <span className="text-slate-600 block">Responsável Técnico &middot; Fazendo Esporte</span>
              <span className="text-emerald-700 font-bold block mt-0.5">WhatsApp: (21) 99999-5359</span>
            </div>

            <div>
              <div className="border-t border-slate-800 w-48 mx-auto mb-2" />
              <strong className="text-slate-900 block text-sm">{currentClient?.name || 'Cliente Parceiro'}</strong>
              <span className="text-slate-500 block">Administração / Gestão Predial</span>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE PRÉ-VISUALIZAÇÃO DE LAUDO INDIVIDUAL NA TELA */}
      {previewTicket && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewTicket(null)}
        >
          <div 
            className="relative max-w-2xl w-full bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 my-8 text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between pb-4 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-900 text-white flex items-center justify-center font-bold">
                  <FileText className="w-5 h-5 text-orange-400" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-purple-700 tracking-wider">
                    Ordem de Serviço / Laudo Técnico
                  </span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <h3 className="text-lg font-black text-slate-900">
                      Protocolo #{previewTicket.ticket_number || previewTicket.id.slice(0, 8)}
                    </h3>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      previewTicket.status === 'feito'
                        ? 'bg-emerald-100 text-emerald-800'
                        : previewTicket.status === 'fazendo'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-orange-100 text-orange-800'
                    }`}>
                      {previewTicket.status === 'feito'
                        ? 'Concluído / Liberado'
                        : previewTicket.status === 'fazendo'
                        ? 'Em Atendimento (Pendência)'
                        : 'A Fazer'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPreviewTicket(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* METADATA CARDS */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4 mb-4 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Condomínio / Cliente:</span>
                <strong className="text-slate-900 block font-black text-sm">{previewTicket.client?.name || 'Cliente'}</strong>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Data do Atendimento:</span>
                <strong className="text-slate-900 block font-black text-sm">{new Date(previewTicket.created_at).toLocaleDateString('pt-BR')}</strong>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Equipamento / Escopo:</span>
                <strong className="text-slate-800 block">{getTicketEquipmentDisplay(previewTicket).name}</strong>
                <span className="font-mono text-purple-700 font-bold text-[11px]">Código: {getTicketEquipmentDisplay(previewTicket).code}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Responsável Técnico:</span>
                <strong className="text-slate-800 block">{previewTicket.requester_name || 'Leandro Amélio'}</strong>
                <span className="text-emerald-700 font-bold text-[11px]">(21) 99999-5359</span>
              </div>
            </div>

            {/* SERVICES DESCRIPTION */}
            <div className="border border-slate-200 rounded-2xl p-4 mb-4 bg-white">
              <h4 className="text-xs font-black uppercase text-purple-900 mb-2 tracking-wide">
                Descrição dos Serviços Realizados:
              </h4>
              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                {previewTicket.description}
              </p>

              {previewTicket.photo_url && (
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-2">Foto Anexada:</span>
                  <img 
                    src={previewTicket.photo_url} 
                    alt="Foto do Atendimento" 
                    className="max-h-56 rounded-xl border border-slate-200 object-contain mx-auto" 
                  />
                </div>
              )}
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `*LAUDO TÉCNICO FAZENDO ESPORTE*\nProtocolo: #${previewTicket.ticket_number}\nCliente: ${previewTicket.client?.name}\nEquipamento: ${getTicketEquipmentDisplay(previewTicket).name}\nStatus: ${previewTicket.status === 'feito' ? '✅ Concluído & Liberado (100% Operacional)' : previewTicket.status === 'fazendo' ? '⏳ Em Atendimento — Pendência / Retorno Técnico' : '🟠 A Fazer (Aguardando Atendimento)'}\nServiço: ${previewTicket.description}\nTécnico: Leandro Amélio (21) 99999-5359`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 transition-all"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                WhatsApp
              </a>

              <button
                type="button"
                onClick={() => {
                  handlePrintSingleTicket(previewTicket);
                }}
                className="bg-gradient-to-r from-orange-500 to-purple-600 hover:from-orange-600 hover:to-purple-700 text-white font-black text-xs px-5 py-2.5 rounded-xl shadow-md flex items-center gap-2 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4 text-white" />
                Imprimir Este Laudo (PDF)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* PRINT-ONLY VIEW: DEDICATED QR CODE PLACARDS & SINGLE LAUDO   */}
      {/* ============================================================ */}
      <div className="hidden print:block">
        {printMode === 'relatorio' ? (
          /* When printing the report, the report sheet above is displayed */
          null
        ) : printMode === 'laudo-single' && selectedTicketForPrint ? (
          /* LAUDO TÉCNICO INDIVIDUAL EM 1 PÁGINA A4 OFICIAL */
          <div className="min-h-screen p-8 text-black bg-white flex flex-col justify-between">
            <div>
              {/* HEADER DO LAUDO */}
              <div className="border-b-2 border-purple-900 pb-4 mb-6 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <img src="/logo.png" alt="Fazendo Esporte" className="w-16 h-16 object-contain" />
                  <div>
                    <div className="text-[11px] font-black uppercase text-purple-900 tracking-wider">
                      SFE - SERVIÇOS FAZENDO ESPORTE
                    </div>
                    <div className="text-2xl font-black text-slate-900">
                      FAZENDO ESPORTE
                    </div>
                    <div className="text-xs text-slate-600">
                      Laudo Técnico de Visita Presencial & Ordem de Serviço
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="bg-purple-900 text-white font-mono font-black text-sm px-3.5 py-1.5 rounded-xl inline-block uppercase">
                    PROTOCOLO #{selectedTicketForPrint.ticket_number || selectedTicketForPrint.id.slice(0, 8)}
                  </div>
                  <div className="text-xs text-slate-600 mt-1 font-bold">
                    SLA Operacional: 48 Horas
                  </div>
                  <div className={`text-[11px] font-black ${
                    selectedTicketForPrint.status === 'feito'
                      ? 'text-emerald-700'
                      : selectedTicketForPrint.status === 'fazendo'
                      ? 'text-amber-700'
                      : 'text-orange-700'
                  }`}>
                    Status: {selectedTicketForPrint.status === 'feito'
                      ? 'Concluído / Liberado (100%)'
                      : selectedTicketForPrint.status === 'fazendo'
                      ? 'Em Atendimento (Retorno / Pendência)'
                      : 'A Fazer (Aguardando Atendimento)'}
                  </div>
                </div>
              </div>

              {/* DADOS DO CLIENTE E ATENDIMENTO */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-300 rounded-2xl p-4 mb-6 text-xs">
                <div>
                  <span className="text-slate-500 font-bold block uppercase text-[10px]">Cliente / Condomínio:</span>
                  <strong className="text-sm text-slate-900 block font-black">{selectedTicketForPrint.client?.name || 'Cliente Parceiro'}</strong>
                  {selectedTicketForPrint.client?.address && (
                    <span className="text-slate-600 block mt-0.5">{selectedTicketForPrint.client.address}</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 font-bold block uppercase text-[10px]">Data do Atendimento:</span>
                  <strong className="text-sm text-slate-900 block font-black">
                    {new Date(selectedTicketForPrint.created_at).toLocaleDateString('pt-BR')}
                  </strong>
                  <span className="text-slate-600">Central Fazendo Esporte: (21) 99999-5359</span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block uppercase text-[10px]">Equipamento / Escopo:</span>
                  <strong className="text-sm text-slate-900 block font-bold">
                    {getTicketEquipmentDisplay(selectedTicketForPrint).name}
                  </strong>
                  <span className="font-mono text-purple-900 font-bold">
                    Código: {getTicketEquipmentDisplay(selectedTicketForPrint).code}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block uppercase text-[10px]">Responsável Técnico:</span>
                  <strong className="text-sm text-slate-900 block font-bold">
                    {selectedTicketForPrint.requester_name || 'Leandro Amélio'}
                  </strong>
                  <span className="text-slate-600">Fazendo Esporte Gestão & Manutenção</span>
                </div>
              </div>

              {/* DESCRIÇÃO DOS SERVIÇOS EXECUTADOS */}
              <div className="border border-slate-300 rounded-2xl p-5 mb-6">
                <h3 className="text-xs font-black uppercase text-purple-900 tracking-wider mb-2 pb-2 border-b border-slate-200 flex items-center justify-between">
                  <span>Relatório Técnico dos Serviços Realizados:</span>
                  <span className={`text-[10px] font-bold ${
                    selectedTicketForPrint.status === 'feito'
                      ? 'text-emerald-700'
                      : selectedTicketForPrint.status === 'fazendo'
                      ? 'text-amber-700'
                      : 'text-orange-700'
                  }`}>
                    {selectedTicketForPrint.status === 'feito'
                      ? '100% Concluído e Liberado'
                      : selectedTicketForPrint.status === 'fazendo'
                      ? 'Pendência / Retorno em Andamento'
                      : 'Aguardando Atendimento'}
                  </span>
                </h3>
                <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {selectedTicketForPrint.description}
                </p>

                {selectedTicketForPrint.resolution_notes && (
                  <div className="mt-4 pt-3 border-t border-slate-200">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                      Conclusão Técnica:
                    </span>
                    <p className="text-xs text-slate-700 italic">
                      {selectedTicketForPrint.resolution_notes}
                    </p>
                  </div>
                )}

                {selectedTicketForPrint.photo_url && (
                  <div className="mt-4 pt-3 border-t border-slate-200">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block mb-2">
                      Registro Fotográfico:
                    </span>
                    <img 
                      src={selectedTicketForPrint.photo_url} 
                      alt="Registro Fotográfico" 
                      className="max-h-48 rounded-xl border border-slate-300 object-contain" 
                    />
                  </div>
                )}
              </div>

              {/* PARECER TÉCNICO DINÂMICO CONFORME STATUS */}
              <div className={`border rounded-2xl p-4 mb-6 text-xs ${
                selectedTicketForPrint.status === 'feito'
                  ? 'bg-emerald-50/50 border-emerald-300 text-slate-700'
                  : 'bg-amber-50/70 border-amber-300 text-slate-800'
              }`}>
                {selectedTicketForPrint.status === 'feito' ? (
                  <>
                    <strong className="text-emerald-800 block mb-1 font-black">
                      Parecer de Liberação Técnica:
                    </strong>
                    Equipamentos inspecionados, revisados e testados pela equipe técnica da Fazendo Esporte.
                    O parque de máquinas encontra-se liberado para o uso seguro de moradores e alunos, atendendo aos padrões de segurança e durabilidade.
                  </>
                ) : selectedTicketForPrint.status === 'fazendo' ? (
                  <>
                    <strong className="text-amber-800 block mb-1 font-black">
                      Parecer Técnico — Atendimento em Andamento / Pendência Registrada:
                    </strong>
                    Visita técnica realizada com pendência identificada (retorno técnico ou substituição de peça em andamento).
                    A equipe técnica da Fazendo Esporte já está acompanhando a resolução definitiva conforme o SLA contratual.
                  </>
                ) : (
                  <>
                    <strong className="text-orange-800 block mb-1 font-black">
                      Parecer Técnico — Chamado Registrado:
                    </strong>
                    Chamado aberto no sistema e aguardando atendimento técnico dentro do prazo SLA de 48 horas úteis.
                  </>
                )}
              </div>
            </div>

            {/* ASSINATURAS OFICIAIS */}
            <div className="pt-6 border-t-2 border-purple-900 grid grid-cols-2 gap-12 text-center text-xs">
              <div>
                <div className="border-t border-slate-800 w-52 mx-auto mb-2" />
                <strong className="text-slate-900 block text-sm">Leandro Amélio</strong>
                <span className="text-slate-600 block">Responsável Técnico &middot; Fazendo Esporte</span>
                <span className="text-emerald-700 font-bold block">(21) 99999-5359</span>
              </div>
              <div>
                <div className="border-t border-slate-800 w-52 mx-auto mb-2" />
                <strong className="text-slate-900 block text-sm">{selectedTicketForPrint.client?.name || 'Cliente Parceiro'}</strong>
                <span className="text-slate-500 block">Administração / Gestão Predial</span>
                <span className="text-slate-400 block text-[10px] mt-0.5">Data: ____/____/________</span>
              </div>
            </div>
          </div>
        ) : (
          /* When printing QR Code(s) for visits */
          <div>
            {(printMode === 'qrcode-single' && printingClient ? [printingClient] : clients).map((c, index) => {
              const qrUrl = clientQrMap[c.id];
              const origin = 'https://fazendoesporte.com.br';
              const visitUrl = `${origin}/visita/${c.slug}`;

              return (
                <div
                  key={c.id}
                  className={`min-h-screen flex flex-col justify-between p-8 text-black bg-white ${
                    index > 0 ? 'page-break' : ''
                  }`}
                >
                  {/* PLACARD BORDER CONTAINER */}
                  <div className="border-4 border-purple-900 rounded-3xl p-8 flex-1 flex flex-col justify-between items-center text-center">
                    {/* PLACARD HEADER */}
                    <div className="w-full pb-6 border-b-2 border-purple-900 flex items-center justify-between">
                      <div className="flex items-center gap-4 text-left">
                        <img
                          src="/logo.png"
                          alt="Logo Fazendo Esporte"
                          className="w-16 h-16 object-contain"
                        />
                        <div>
                          <div className="text-xs font-black uppercase text-purple-900 tracking-wider">
                            SFE - SERVIÇOS FAZENDO ESPORTE
                          </div>
                          <div className="text-2xl font-black text-slate-900">
                            FAZENDO ESPORTE
                          </div>
                          <div className="text-xs text-slate-600">
                            Gestão & Manutenção de Parques Fitness
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="bg-purple-900 text-white text-xs font-black px-3.5 py-1.5 rounded-xl uppercase tracking-wider">
                          SLA 48 Horas
                        </div>
                        <div className="text-[11px] text-slate-600 font-bold mt-1">
                          Leandro Amélio &middot; (21) 99999-5359
                        </div>
                      </div>
                    </div>

                    {/* MAIN CONTENT AREA */}
                    <div className="my-8 flex flex-col items-center max-w-lg">
                      <span className="text-xs font-black uppercase tracking-widest text-orange-600 bg-orange-50 border border-orange-200 px-4 py-1 rounded-full mb-3">
                        Placa de Check-in & Visita Técnica
                      </span>

                      <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tight mb-2">
                        {c.name}
                      </h1>
                      {c.address && (
                        <p className="text-xs text-slate-500 mb-6">{c.address}</p>
                      )}

                      {/* BIG SHARP QR CODE */}
                      <div className="bg-white p-6 rounded-3xl border-4 border-slate-900 shadow-lg my-4">
                        {qrUrl ? (
                          <img
                            src={qrUrl}
                            alt={`QR Code Visita ${c.name}`}
                            className="w-64 h-64 object-contain"
                          />
                        ) : null}
                      </div>

                      <div className="font-mono font-bold text-sm text-purple-900 mt-2 bg-purple-50 px-4 py-1 rounded-lg border border-purple-200">
                        {visitUrl}
                      </div>

                      {/* INSTRUCTIONS */}
                      <div className="mt-6 bg-slate-50 border border-slate-300 rounded-2xl p-5 text-center text-xs text-slate-700 leading-relaxed">
                        <strong className="block text-sm text-purple-900 font-black mb-1">
                          EXCLUSIVO TÉCNICO LEANDRO AMÉLIO
                        </strong>
                        Aponte a câmera do celular ao chegar no condomínio para registrar data, hora e descrição dos serviços realizados no relatório executivo.
                      </div>
                    </div>

                    {/* PLACARD FOOTER */}
                    <div className="w-full pt-6 border-t-2 border-purple-900 flex items-center justify-between text-xs text-slate-600">
                      <div>
                        <strong>Responsável Técnico:</strong> Leandro Amélio
                      </div>
                      <div>
                        <strong>WhatsApp Suporte:</strong> (21) 99999-5359
                      </div>
                      <div>
                        <strong>E-mail:</strong> fazendoesporte2022@gmail.com
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}