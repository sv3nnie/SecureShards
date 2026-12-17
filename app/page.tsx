"use client";
import { useState } from "react";
import GenerateTab from "./GenerateTab";
import RecoverTab from "./RecoverTab";
import FAQ from "./faq";

export default function Home() {
  const [recover, setRecover] = useState(false);
  return (
    <main>
      <svg className="engraving" viewBox="0 0 720 960" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 82 }, (_, i) => (
          <path
            key={i}
            d={`M${260 + i * 12} -60 C${1040 - i * 4} 240 ${-400 + i * 9} 630 ${120 + i * 11} 1020`}
          />
        ))}
      </svg>
      <header>
        <div className="brand">SecureShards</div>
        <nav>
          <button onClick={() => document.querySelector("dialog")?.showModal()}>How it works</button>
          <a href="https://github.com/sv3nnie/secureshards" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
        </nav>
      </header>
      <h1 className="modes">
        <button aria-pressed={!recover} onClick={() => setRecover(false)}>
          Split
        </button>
        <button aria-pressed={recover} onClick={() => setRecover(true)}>
          Recover
        </button>
      </h1>
      {recover ? <RecoverTab /> : <GenerateTab />}
      <footer>
        <p>Encryption and recovery happen in your browser.</p>
        <a href="https://sv3n.me" target="_blank" rel="noopener noreferrer">
          sv3n.me
        </a>
      </footer>
      <FAQ />
    </main>
  );
}
