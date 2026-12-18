import type { Category } from '../sms/types';
import { taxCategory } from './tax-rules';

/** 사용자가 수정해서 학습된 규칙: 정규화한 가맹점명이 match로 시작하면 적용. */
export type LearnedRule = Category & { match: string };

type Rule = { re: RegExp } & Category;
const v = (re: RegExp, l2: string, l3?: string): Rule => ({ re, l1: '변동비', l2, l3 });

/** 통신사 가맹점(KT-… 등). 'KTX'(기차)와 구분하려고 영문자가 바로 이어지면 제외. */
export const TELECOM = /^(KT|SKT|LGU\+?|LG\s*유플러스|엘지유플러스|케이티|에스케이텔레콤)(?![A-Za-z])/i;

/** 기본 사전(CLAUDE.md §2.5). 순서가 곧 우선순위 — 더 구체적인 것을 위에. 가맹점명이 잘려 와도 맞도록 접두어·포함 일치. */
export const DEFAULT_RULES: Rule[] = [
  { re: /아파트\s*관리비/, l1: '고정비', l2: '관리비', l3: '아파트관리비' },
  { re: TELECOM, l1: '고정비', l2: '공과금', l3: '통신비' },
  v(/이마트24|emart24/i, '편의점', '이마트24'),
  v(/씨유|\bCU\b/, '편의점', 'CU'),
  v(/GS25|지에스25/, '편의점', 'GS25'),
  v(/세븐일레븐|7-?ELEVEN/i, '편의점', '세븐일레븐'),
  v(/GS더프레시|지에스더프레시/, '마트', 'GS더프레시'),
  v(/하나로마트|농협하나로|하나로클럽/, '마트', '농협하나로'),
  v(/축산업협동조|축협/, '마트', '축협'),
  v(/이마트/, '마트', '이마트'),
  v(/SSG|에스에스지/i, '마트', 'SSG'),
  v(/^네이버|NAVER/i, '쇼핑', '네이버'),
  v(/신세계/, '쇼핑', '신세계'),
  v(/다이소/, '쇼핑', '다이소'),
  v(/무인양품|아이파크몰|오늘의집|버킷플레이|무신사/i, '쇼핑', '기타'),
  v(/올리브영/, '쇼핑', '올리브영'),
  v(/우아한형제|배달의민족|배민/, '배달', '우아한형제들'),
  v(/쿠팡이츠|요기요/, '배달', '기타'),
  v(/KTX|코레일|SRT|에스알|한국철도공사/i, '교통', '기차'),
  v(/대한항공/, '교통', '대한항공'),
  v(/제주항공/, '교통', '제주항공'),
  v(/아시아나항공/, '교통', '아시아나항공'),
  v(/티웨이항공|진에어|에어부산|에어서울/, '교통', '기타'),
  v(/티머니|택시|카카오T|버스|지하철/, '교통', '기타'),
  v(/오일뱅크/, '차량', '오일뱅크'),
  v(/에스오일|S-?OIL/i, '차량', '에스오일'),
  v(/주유소|칼텍스|SK에너지/, '차량', '주유'),
  v(/세차|오토워시|카워시/, '차량', '세차'),
  v(/카센터|자동차정비|오토모빌|타이어|스피드메이트|오토큐/, '차량', '정비'),
  v(/주차장|파킹|하이패스|한국도로공사/, '차량', '주차·통행료'),
  v(/푸드스트리트/, '카페&외식', '푸드스트리트'),
  v(/자판기/, '카페&외식', '자판기'),
  v(/스타벅스|투썸|이디야|빽다방|컴포즈|메가.*커피|커피|카페/, '카페&외식', '카페'),
  v(/식당|김밥|국밥|맥도날드|버거|롯데리아|치킨|막국수|제면|소바|만두|순대|포차/, '카페&외식', '식당'),
  v(/파리바게뜨|파리크라상|뚜레쥬르|베이커리|빵/, '카페&외식', '베이커리'),
  v(/웰스토리/, '카페&외식', '구내식당'),
  v(/롯데시네마|CGV|메가박스/i, '문화', '영화'),
  v(/롯데월드|에버랜드/, '문화', '기타'),
  v(/교보문고/, '문화', '교보문고'),
  v(/우체국/, '문화', '우체국'),
  v(/약국/, '의료', '약국'),
  v(/병원|대학교부속|의원|치과|내과|외과|소아과|이비인후과|피부과|안과/, '의료', '병의원'),
];

/** 전각 문자(ＳＳＧ．ＣＯＭ)·공백을 정리해 비교한다. */
export const normalizeMerchant = (s: string) => s.normalize('NFKC').replace(/\s+/g, '');

export type MerchantMatch = Category & { source: 'learned' | 'local' | 'default' | 'fallback' };

/** 1순위 학습 규칙 → 2순위 개인 단골(localMerchants) → 3순위 기본 사전 → 변동비/기타(검토 필요). */
export function classifyMerchant(
  merchant: string,
  opts: { learned?: LearnedRule[]; localMerchants?: Partial<Record<string, string[]>> } = {},
): MerchantMatch {
  const name = normalizeMerchant(merchant);
  const learned = opts.learned?.find((r) => name.startsWith(normalizeMerchant(r.match)));
  if (learned) return { l1: learned.l1, l2: learned.l2, l3: learned.l3, source: 'learned' };
  const tax = taxCategory(merchant, 'card');
  if (tax) return { l1: '세금', l2: tax, source: 'default' };
  for (const [l2, names] of Object.entries(opts.localMerchants ?? {})) {
    const hit = names?.find((n) => name.includes(normalizeMerchant(n)));
    if (hit) return { l1: '변동비', l2, l3: hit, source: 'local' };
  }
  const half = merchant.normalize('NFKC');
  const rule = DEFAULT_RULES.find((r) => r.re.test(half) || r.re.test(name));
  if (rule) return { l1: rule.l1, l2: rule.l2, l3: rule.l3, source: 'default' };
  return { l1: '변동비', l2: '기타', source: 'fallback' };
}
