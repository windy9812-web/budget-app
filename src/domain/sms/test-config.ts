import type { DomainConfig } from '../config';

/** 테스트 전용 가짜 설정 (personal.example.json과 같은 수준의 값). */
export const testConfig: DomainConfig = {
  salaryDay: 21,
  utilityAccountTail: '000000',
  childName: '홍길동',
  allocation: [
    { to: 'utility', amount: 1_000_000 },
    { to: 'child', amount: 100_000 },
    { to: 'living', amount: 2_000_000 },
  ],
  childSupport: { amount: 500_000, startMonth: '2026-03' },
  localMerchants: { 마트: ['동네마트'], '카페&외식': ['단골식당'], 차량: ['동네주유소'] },
  loans: [{ id: 'me-samsunglife', interestMatch: ['약대'] }, { id: 'me-bank' }],
  selfNames: ['홍길순'],
  smsSenders: { wooriCard: '15889955', samsungCard: '15888900', wooriBank: '15885000' },
};
