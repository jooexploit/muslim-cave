import React from 'react';
import { SupportLink } from '@/components/layout/ListenerTools';
import Image from 'next/image';
import { BidiText } from '@/components/common/BidiText';

export function EditorialFooter() {
  return (
    <footer className="w-full border-t border-[#262626] bg-[#0c0c0c] mt-8 sm:mt-12 pt-6 sm:pt-8 pb-6 text-[#a3a3a3] select-none">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Brand Identity */}
          <div className="flex flex-wrap justify-center items-center gap-2.5">
            <Image
              src="/brand/symbol-green-badge.svg"
              alt="Muslim Cave"
              width={24}
              height={24}
              unoptimized
              className="w-6 h-6 rounded-full object-contain shadow-sm"
            />
            <span className="font-extrabold text-sm tracking-tight text-white">
              Muslim Cave
            </span>
            <span className="text-xs text-[#525252]">•</span>
            <span className="text-xs text-[#737373]">
              Islamic Audio Sanctuary
            </span>
          </div>

          <SupportLink />
          {/* Bilingual Arabic Tagline & Copyright */}
          <div className="flex items-center gap-4 text-xs text-[#737373]">
            <p dir="rtl" lang="ar" className="font-arabic text-[#a3a3a3] text-xs">
              <BidiText dir="rtl">كهف المسلم • منصة الاستماع الإسلامي الموثوقة</BidiText>
            </p>
            <span className="text-[#525252]">•</span>
            <p>© {new Date().getFullYear()}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
