/**
 * @fileoverview Interactive Collide 2.0 Landing Page (LandingView.jsx).
 *
 * Single continuous WebGL galaxy-merger scrollytelling experience across 5 natural
 * narrative acts, culminating in the smooth glide-up reveal of the Collide Web IDE.
 * Built with Event Horizon palette, natural copy (zero tech-stack jargon),
 * guaranteed optical text contrast, and WCAG motion controls.
 *
 * @module components/LandingView
 */

import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Mic, Terminal, Folder, Users } from 'lucide-react';
import GalaxyCanvas from './GalaxyCanvas';
import CollideLogo from './CollideLogo';

const ACTS = [
  {
    id: 'intro',
    navLabel: 'Overview',
    targetProgress: 0.0,
    max: 0.19,
    align: 'center',
    title: 'Code together, right in your browser.',
    body: 'A complete IDE you can open from anywhere — edit files, talk with your team, and run your code with zero setup.',
  },
  {
    id: 'editing',
    navLabel: 'Live editing',
    targetProgress: 0.31,
    max: 0.46,
    align: 'left',
    title: 'Edit the same file at the same time.',
    body: 'See your teammates’ cursors move live and write together without overwriting each other’s work.',
  },
  {
    id: 'voice',
    navLabel: 'Voice',
    targetProgress: 0.56,
    max: 0.68,
    align: 'left',
    title: 'Talk without leaving your code.',
    body: 'Jump into voice or message your team right inside the room — no switching windows or setting up another call.',
  },
  {
    id: 'ide',
    navLabel: 'Full IDE',
    targetProgress: 0.76,
    max: 0.84,
    align: 'center',
    title: 'Everything you expect from a desktop IDE.',
    body: 'Multi-file projects, integrated console, instant execution, and simple room permissions — ready in any tab.',
  },
  {
    id: 'workspace',
    navLabel: 'Workspace',
    targetProgress: 0.96,
    max: 1.0,
    align: 'portal',
    title: '',
    body: '',
  },
];

export default function LandingView({ onStartCoding, onSignIn }) {
  const trackRef = useRef(null);
  const scrollProgressRef = useRef(0);
  const portalWrapRef = useRef(null);
  const copyWrapRef = useRef(null);
  const dockWrapRef = useRef(null);
  const scrollHintRef = useRef(null);
  const cursorChipsRef = useRef(null);
  const voiceChipRef = useRef(null);

  const [activeAct, setActiveAct] = useState(0);
  const [paused, setPaused] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    let rafId = 0;

    const syncScroll = () => {
      const el = trackRef.current;
      if (!el) return;
      const maxScroll = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      scrollProgressRef.current = raw;

      const idx = ACTS.findIndex((a) => raw <= a.max);
      const nextAct = idx === -1 ? ACTS.length - 1 : idx;
      setActiveAct((prev) => (prev === nextAct ? prev : nextAct));

      // Direct compositor DOM updates for 60fps zero-re-render transitions
      const portalT = Math.max(0, Math.min(1, (raw - 0.82) / 0.14));
      const portalEase = 1 - Math.pow(1 - portalT, 3);

      if (copyWrapRef.current) {
        copyWrapRef.current.style.opacity = String((1 - portalEase).toFixed(3));
        copyWrapRef.current.style.transform = `translate3d(0, ${(-portalEase * 22).toFixed(1)}px, 0)`;
      }

      if (portalWrapRef.current) {
        portalWrapRef.current.style.opacity = String(portalEase.toFixed(3));
        portalWrapRef.current.style.transform = `translate3d(0, ${((1 - portalEase) * 56).toFixed(1)}px, 0)`;
        portalWrapRef.current.style.pointerEvents = portalEase > 0.35 ? 'auto' : 'none';
      }

      if (dockWrapRef.current) {
        const dockOpacity = Math.max(0, 1 - portalEase * 1.15);
        dockWrapRef.current.style.opacity = String(dockOpacity.toFixed(3));
        dockWrapRef.current.style.transform = `translate3d(0, ${(portalEase * 18).toFixed(1)}px, 0)`;
        dockWrapRef.current.style.pointerEvents = dockOpacity > 0.15 ? 'auto' : 'none';
      }

      if (scrollHintRef.current) {
        const hintOpacity = Math.max(0, 1 - raw / 0.08);
        scrollHintRef.current.style.opacity = String(hintOpacity.toFixed(3));
      }

      if (cursorChipsRef.current) {
        const chipVis =
          Math.max(0, Math.min(1, (raw - 0.20) / 0.08)) *
          Math.max(0, Math.min(1, (0.45 - raw) / 0.08));
        cursorChipsRef.current.style.opacity = String(chipVis.toFixed(3));
        cursorChipsRef.current.style.transform = `translate3d(0, ${((1 - chipVis) * 10).toFixed(1)}px, 0)`;
      }

      if (voiceChipRef.current) {
        const vVis =
          Math.max(0, Math.min(1, (raw - 0.47) / 0.07)) *
          Math.max(0, Math.min(1, (0.67 - raw) / 0.07));
        voiceChipRef.current.style.opacity = String(vVis.toFixed(3));
        voiceChipRef.current.style.transform = `translate3d(0, ${((1 - vVis) * 10).toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        syncScroll();
      });
    };

    syncScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const scrollToProgress = (targetProgress) => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: Math.round(targetProgress * maxScroll),
      behavior: paused ? 'auto' : 'smooth',
    });
  };

  const currentAct = ACTS[activeAct] || ACTS[0];
  const isLeftAligned = currentAct.align === 'left';

  return (
    <div
      ref={trackRef}
      className="relative w-full bg-[#04040a] text-[#f1f4ff] selection:bg-[#7b5cff]/40 selection:text-white"
      style={{ height: '500vh' }}
    >
      {/* Persistent Sticky 100vh Stage */}
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* Live GPU WebGL Colliding Galaxies */}
        <div className="absolute inset-0" style={{ zIndex: 1 }}>
          <GalaxyCanvas mode="scroll" scrollProgressRef={scrollProgressRef} paused={paused} />
        </div>

        {/* Dynamic Optical Scrim guaranteeing crisp text legibility at every scroll position */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none transition-all duration-500"
          style={{
            zIndex: 2,
            background: isLeftAligned
              ? 'linear-gradient(90deg, rgba(4,4,10,0.84) 0%, rgba(4,4,10,0.50) 42%, rgba(4,4,10,0.0) 76%)'
              : activeAct === 4
              ? 'linear-gradient(180deg, rgba(4,4,10,0.22) 0%, rgba(4,4,10,0.68) 68%, rgba(4,4,10,0.92) 100%)'
              : 'radial-gradient(ellipse at center, rgba(4,4,10,0.62) 0%, rgba(4,4,10,0.24) 54%, rgba(4,4,10,0.0) 100%)',
          }}
        />

        {/* Foreground Content Layer */}
        <div
          className="relative h-full w-full max-w-[1380px] mx-auto px-6 sm:px-10 py-6 flex flex-col justify-between pointer-events-none"
          style={{ zIndex: 4 }}
        >
          {/* Hairline Top Navigation */}
          <header className="flex items-center justify-between pointer-events-auto">
            <button
              type="button"
              onClick={() => scrollToProgress(0)}
              className="text-white/95 hover:text-white transition-colors cursor-pointer"
              aria-label="Scroll to top"
            >
              <CollideLogo size={18} orbColor="#7B5CFF" />
            </button>

            <nav className="hidden md:flex items-center gap-8 text-[13px] text-white/55" aria-label="Landing sections">
              {ACTS.slice(1).map((act, i) => {
                const idx = i + 1;
                const active = activeAct === idx;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => scrollToProgress(act.targetProgress)}
                    className={`transition-colors cursor-pointer ${
                      active ? 'text-white font-medium' : 'hover:text-white/90'
                    }`}
                  >
                    {act.navLabel}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                className="text-[13px] text-white/75 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={onStartCoding}
                className="px-4 py-1.5 rounded-full text-[13px] font-semibold bg-[#e6ff55] text-[#050608] hover:bg-[#eeff80] transition-colors cursor-pointer whitespace-nowrap"
              >
                Start coding
              </button>
            </div>
          </header>

          {/* Floating Subtle Multiplayer Cursor Chips in Act II */}
          <div
            ref={cursorChipsRef}
            aria-hidden="true"
            className="hidden lg:block absolute right-[18%] top-[34%] pointer-events-none"
            style={{ opacity: 0, willChange: 'transform, opacity' }}
          >
            <div className="flex flex-col gap-16 items-end">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#38bdf8]/40 bg-[#080a12]/80 backdrop-blur-md text-xs text-white/90 shadow-lg">
                <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]" />
                <span className="font-medium">Omer</span>
                <span className="text-white/45 font-code text-[11px]">app.tsx:42</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#a78bfa]/40 bg-[#080a12]/80 backdrop-blur-md text-xs text-white/90 shadow-lg -mr-10">
                <span className="w-1.5 h-1.5 rounded-full bg-[#a78bfa]" />
                <span className="font-medium">Hamza</span>
                <span className="text-white/45 font-code text-[11px]">app.tsx:44</span>
              </div>
            </div>
          </div>

          {/* Floating Subtle Voice Indicator Chip in Act III */}
          <div
            ref={voiceChipRef}
            aria-hidden="true"
            className="hidden lg:flex absolute right-[16%] top-[46%] items-center gap-3 px-4 py-2 rounded-full border border-white/15 bg-[#0b0d16]/75 backdrop-blur-xl text-xs text-white/90 shadow-2xl pointer-events-none"
            style={{ opacity: 0, willChange: 'transform, opacity' }}
          >
            <span className="w-2 h-2 rounded-full bg-[#34d399]" />
            <Mic size={14} className="text-[#34d399]" />
            <span className="font-medium">Voice room active</span>
            <span className="text-white/45">3 teammates</span>
          </div>

          {/* Center / Left Editorial Story Block (Acts I–IV) */}
          <div
            ref={copyWrapRef}
            className={`my-auto transition-all duration-300 ${
              isLeftAligned ? 'max-w-xl text-left' : 'max-w-2xl mx-auto text-center'
            }`}
            style={{ willChange: 'transform, opacity' }}
          >
            {currentAct.title ? (
              <>
                <h1
                  className="display-editorial hero-gradient-text"
                  style={{
                    fontSize: activeAct === 0 ? 'clamp(36px, 5.6vw, 66px)' : 'clamp(30px, 4.2vw, 52px)',
                  }}
                >
                  {currentAct.title}
                </h1>
                <p
                  className={`text-sm sm:text-base text-white/65 mt-5 leading-relaxed ${
                    isLeftAligned ? 'max-w-md' : 'max-w-lg mx-auto'
                  }`}
                >
                  {currentAct.body}
                </p>
              </>
            ) : null}
          </div>

          {/* Act V: Full Web IDE Portal Gliding Up Under the Eclipse Crown */}
          <div
            ref={portalWrapRef}
            className="absolute inset-x-0 bottom-0 px-4 sm:px-8 pb-6 sm:pb-8 flex flex-col items-center justify-end"
            style={{ opacity: 0, transform: 'translate3d(0, 56px, 0)', pointerEvents: 'none', willChange: 'transform, opacity' }}
          >
            <div className="text-center mb-5 max-w-xl">
              <h2 className="display-editorial hero-gradient-text text-2xl sm:text-4xl">
                Open a tab. Start building together.
              </h2>
            </div>

            {/* Authentic Collide 2.0 IDE Preview Window */}
            <div className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#080a12]/92 backdrop-blur-2xl shadow-[0_-24px_80px_rgba(0,0,0,0.82)] overflow-hidden">
              {/* Window Top Bar */}
              <div className="px-4 py-2.5 border-b border-white/10 bg-[#0b0d16]/90 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <CollideLogo size={14} showText={false} />
                  <span className="text-white/85 font-medium">checkout-service</span>
                  <div className="hidden sm:flex items-center gap-1 ml-2 font-code text-[11px]">
                    <span className="px-2.5 py-1 rounded-t border-b-2 border-[#7b5cff] text-white">server.ts</span>
                    <span className="px-2.5 py-1 text-white/45">orders.ts</span>
                    <span className="px-2.5 py-1 text-white/45">package.json</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="hidden sm:flex items-center -space-x-1.5">
                    <span className="w-5 h-5 rounded-full bg-[#38bdf8] text-[#04040a] text-[10px] font-bold flex items-center justify-center">O</span>
                    <span className="w-5 h-5 rounded-full bg-[#a78bfa] text-[#04040a] text-[10px] font-bold flex items-center justify-center">H</span>
                    <span className="w-5 h-5 rounded-full bg-[#34d399] text-[#04040a] text-[10px] font-bold flex items-center justify-center">S</span>
                  </div>
                  <button
                    type="button"
                    onClick={onStartCoding}
                    className="px-3 py-1 rounded-md bg-[#e6ff55] text-[#050608] font-semibold text-xs hover:bg-[#eeff80] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Run
                  </button>
                </div>
              </div>

              {/* IDE Split Content */}
              <div className="grid grid-cols-12 min-h-[230px] sm:min-h-[260px]">
                {/* File Explorer */}
                <div className="hidden sm:flex col-span-3 flex-col border-r border-white/10 bg-[#0b0d16]/70 p-3 font-code text-xs text-white/50 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-ui uppercase tracking-wider text-white/35 mb-1">
                    <Folder size={12} />
                    <span>Files</span>
                  </div>
                  <div className="text-white/65">src/</div>
                  <div className="pl-3 py-0.5 rounded bg-[#181c30] text-white flex items-center justify-between">
                    <span>server.ts</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]" />
                  </div>
                  <div className="pl-3">orders.ts</div>
                  <div className="pl-3">auth.ts</div>
                  <div>package.json</div>
                </div>

                {/* Editor + Integrated Console */}
                <div className="col-span-12 sm:col-span-6 flex flex-col justify-between bg-[#06070d]">
                  <div className="p-4 font-code text-xs leading-6 text-white/85 space-y-0.5">
                    <div>
                      <span className="text-white/25 mr-4">01</span>
                      <span className="text-[#a78bfa]">import</span> &#123; createApp &#125;{' '}
                      <span className="text-[#a78bfa]">from</span>{' '}
                      <span className="text-[#38bdf8]">&quot;./runtime&quot;</span>;
                    </div>
                    <div>
                      <span className="text-white/25 mr-4">02</span>
                    </div>
                    <div>
                      <span className="text-white/25 mr-4">03</span>
                      <span className="text-[#a78bfa]">const</span> app = createApp();
                    </div>
                    <div className="flex items-center">
                      <span className="text-white/25 mr-4">04</span>
                      <span>
                        app.post(<span className="text-[#38bdf8]">&quot;/orders&quot;</span>, createOrder);
                      </span>
                      <span className="inline-block w-[1.5px] h-4 ml-0.5 bg-[#a78bfa]" />
                      <span className="ml-1 px-1.5 rounded text-[10px] font-ui font-semibold bg-[#a78bfa] text-[#04040a]">
                        Hamza
                      </span>
                    </div>
                    <div>
                      <span className="text-white/25 mr-4">05</span>
                      <span>app.listen(3000);</span>
                    </div>
                  </div>

                  <div className="px-4 py-2.5 border-t border-white/10 bg-[#0b0d16]/80 font-code text-[11px] flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[#34d399]">
                      <Terminal size={12} />
                      <span>Server ready on port 3000 (92ms)</span>
                    </div>
                    <span className="text-white/35 hidden md:inline">Exit 0</span>
                  </div>
                </div>

                {/* People + Voice Dock */}
                <div className="hidden sm:flex col-span-3 flex-col justify-between border-l border-white/10 bg-[#0b0d16]/70 p-3 text-xs">
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-white/40 pb-1.5 border-b border-white/10">
                      <Users size={12} />
                      <span>People (3)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-white/85">Omer</span>
                      <span className="text-[11px] text-white/45">Owner</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-white/85">Hamza</span>
                      <span className="text-[11px] text-[#34d399]">Speaking</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-white/85">Sara</span>
                      <span className="text-[11px] text-white/45">Editor</span>
                    </div>
                  </div>

                  <div className="pt-3 flex justify-center">
                    <div className="px-3 py-1.5 rounded-full border border-white/15 bg-[#04040a]/75 backdrop-blur-md flex items-center gap-2.5 text-[11px] text-white/80">
                      <Mic size={12} className="text-[#34d399]" />
                      <span>In voice</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Final Action Row */}
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={onStartCoding}
                className="px-6 py-2.5 rounded-full text-sm font-semibold bg-[#e6ff55] text-[#050608] hover:bg-[#eeff80] transition-colors cursor-pointer whitespace-nowrap shadow-xl"
              >
                Create free account
              </button>
              <button
                type="button"
                onClick={onSignIn}
                className="px-5 py-2.5 rounded-full text-sm font-medium border border-white/20 bg-white/[0.05] text-white hover:bg-white/[0.1] backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign in
              </button>
            </div>
          </div>

          {/* Bottom Bar: Motion Toggle + Single Signature Frosted Liquid-Glass Dock + Scroll Hint */}
          <div className="flex items-end justify-between gap-4">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/12 bg-white/[0.04] hover:bg-white/[0.09] text-xs text-white/60 hover:text-white transition-colors cursor-pointer"
              aria-label={paused ? 'Play background animation' : 'Pause background animation'}
            >
              {paused ? <Play size={12} /> : <Pause size={12} />}
              <span>{paused ? 'Play' : 'Pause'}</span>
            </button>

            {/* Single Quiet Frosted Liquid-Glass Dock */}
            <div
              ref={dockWrapRef}
              className="pointer-events-auto flex items-center gap-4 pl-4 sm:pl-5 pr-1.5 py-1.5 rounded-full border border-white/15 bg-[#0b0d16]/80 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_18px_42px_rgba(0,0,0,0.65)]"
              style={{ willChange: 'transform, opacity' }}
            >
              <span className="text-xs text-white/85 hidden sm:inline whitespace-nowrap">
                Open a workspace in seconds
              </span>
              <button
                type="button"
                onClick={onStartCoding}
                className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#e6ff55] text-[#050608] hover:bg-[#eeff80] transition-colors cursor-pointer whitespace-nowrap"
              >
                Start coding
              </button>
            </div>

            <div
              ref={scrollHintRef}
              className="hidden sm:flex items-center gap-2 text-xs text-white/45"
              style={{ willChange: 'opacity' }}
            >
              <span>Scroll to explore</span>
            </div>
          </div>
        </div>

        {/* Hairline Right-Edge Scroll Progress Ticks */}
        <div
          className="hidden md:flex fixed right-5 top-1/2 -translate-y-1/2 flex-col gap-2.5 pointer-events-auto"
          style={{ zIndex: 10 }}
          aria-label="Scroll progress navigation"
        >
          {ACTS.map((act, idx) => (
            <button
              key={act.id}
              type="button"
              onClick={() => scrollToProgress(act.targetProgress)}
              title={act.navLabel}
              aria-label={`Jump to ${act.navLabel}`}
              className={`w-1 rounded-full transition-all cursor-pointer ${
                activeAct === idx
                  ? 'h-6 bg-[#e6ff55]'
                  : 'h-2 bg-white/25 hover:bg-white/55'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
