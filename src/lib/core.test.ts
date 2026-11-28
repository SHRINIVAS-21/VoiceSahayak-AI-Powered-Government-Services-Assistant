import test from 'node:test';
import assert from 'node:assert/strict';
import {
  retrieveRelevantSchemes,
  isSafeGovernmentUrl,
  recommendGrievancePortal,
} from './ragEngine';
import { evaluateEligibility, summarizeEligibility } from './eligibility';
import {
  addRecentQuery,
  MAX_RECENT_QUERIES,
  removeRecentQuery,
  type RecentQueryItem,
} from './recentQueries';
import {
  cleanWisprTranscript,
  downsampleFloat32,
  encodeMono16BitWav,
  mapDetectedLanguageToUiCode,
} from './wisprFlow';
import type { CitizenProfile } from '../types';

test('RAG engine ranks PM-KISAN and Rythu Bharosa for Andhra Pradesh farmer query', () => {
  const { schemes, sources } = retrieveRelevantSchemes(
    'I am a small farmer in Andhra Pradesh needing crop and kisan support',
    { state: 'Andhra Pradesh', limit: 4 }
  );

  assert.equal(schemes.length, 4);
  const topIds = schemes.map((s) => s.id);
  assert.ok(topIds.includes('pm-kisan'), 'Expected pm-kisan in top results');
  assert.ok(
    topIds.includes('rythu-bharosa-ap-tg'),
    'Expected rythu-bharosa-ap-tg for Andhra Pradesh farmer'
  );
  assert.ok(sources.every((src) => isSafeGovernmentUrl(src.officialPortalUrl)));
});

test('RAG engine handles Hindi Devanagari and Telugu script queries accurately', () => {
  const hindi = retrieveRelevantSchemes('मेरी माँ को वृद्धावस्था पेंशन और आयुष्मान इलाज चाहिए');
  const hindiIds = hindi.schemes.map((s) => s.id);
  assert.ok(hindiIds.includes('nsap-old-age-pension'), 'Expected NSAP pension for Hindi pension query');
  assert.ok(hindiIds.includes('ayushman-pmjay'), 'Expected Ayushman Bharat for Hindi health query');

  const telugu = retrieveRelevantSchemes('నేను రైతును నాకు రేషన్ కార్డు కావాలి', {
    state: 'Telangana',
  });
  const teluguIds = telugu.schemes.map((s) => s.id);
  assert.ok(teluguIds.includes('nfsa-ration-card'), 'Expected NFSA ration scheme for Telugu ration query');
});

test('Eligibility engine matches rural small farmer accurately', () => {
  const farmerProfile: CitizenProfile = {
    fullName: 'Ramesh Kumar',
    state: 'Uttar Pradesh',
    age: 42,
    gender: 'male',
    occupation: 'farmer',
    annualIncomeInr: 120000,
    residence: 'rural',
    socialCategory: 'obc',
    hasRationOrBplCard: true,
    ownsAgriculturalLand: true,
    hasGirlChildUnder10: true,
  };

  const results = evaluateEligibility(farmerProfile);
  const eligibleIds = results.filter((r) => r.status === 'eligible').map((r) => r.scheme.id);

  assert.ok(eligibleIds.includes('pm-kisan'), 'Landholding farmer should qualify for PM-KISAN');
  assert.ok(eligibleIds.includes('pm-fasal-bima'), 'Farmer should qualify for PM Fasal Bima');
  assert.ok(eligibleIds.includes('ayushman-pmjay'), 'Low-income ration holder should qualify for Ayushman Bharat');
  assert.ok(eligibleIds.includes('sukanya-samriddhi'), 'Parent of girl child <10 should qualify for Sukanya Samriddhi');
  assert.ok(eligibleIds.includes('mgnrega'), 'Rural resident should qualify for MGNREGA');
  assert.ok(!eligibleIds.includes('pm-ujjwala'), 'Male applicant should not qualify directly for PM Ujjwala');
  assert.ok(!eligibleIds.includes('rythu-bharosa-ap-tg'), 'UP resident should not qualify for AP/TG state scheme');

  const summary = summarizeEligibility(results);
  assert.ok(summary.eligibleCount >= 5);
});

test('Eligibility engine enforces Ayushman Bharat 70+ universal senior coverage regardless of income', () => {
  const seniorProfile: CitizenProfile = {
    fullName: 'Savitri Devi',
    state: 'Maharashtra',
    age: 72,
    gender: 'female',
    occupation: 'retired_unemployed',
    annualIncomeInr: 550000,
    residence: 'urban',
    socialCategory: 'general',
    hasRationOrBplCard: false,
    ownsAgriculturalLand: false,
    hasGirlChildUnder10: false,
  };

  const results = evaluateEligibility(seniorProfile);
  const ayushman = results.find((r) => r.scheme.id === 'ayushman-pmjay');
  assert.ok(ayushman);
  assert.equal(ayushman.status, 'eligible', 'Citizen aged 70+ must qualify for Ayushman Vaya Vandana regardless of income');
});

test('Safe URL validator blocks unsafe protocols and allows https government URLs', () => {
  assert.equal(isSafeGovernmentUrl('https://pmkisan.gov.in/'), true);
  assert.equal(isSafeGovernmentUrl('javascript:alert(1)'), false);
  assert.equal(isSafeGovernmentUrl('data:text/html,<h1>x</h1>'), false);
  assert.equal(isSafeGovernmentUrl('http://insecure.example.com'), false);
});

test('Grievance portal recommender routes complaints to the correct official Indian portal', () => {
  assert.equal(
    recommendGrievancePortal('My PM-KISAN installment has not arrived for 6 months').id,
    'pm-kisan-helpdesk'
  );
  assert.equal(
    recommendGrievancePortal('Ration shop dealer is charging extra money for free rice').id,
    'pds-food-helpline'
  );
  assert.equal(
    recommendGrievancePortal('Village handpump is broken for three weeks').id,
    'state-jan-sunwai'
  );
  assert.equal(
    recommendGrievancePortal('Central pension office file has been delayed for 4 months').id,
    'cpgrams'
  );
});

test('Recent queries keeps at most 5 items, deduplicates case-insensitively, and supports removal', () => {
  let list: RecentQueryItem[] = [];
  const queries = [
    'PM-KISAN status check',
    'Ayushman Bharat 70+ card',
    'Ration card renewal',
    'PM Awas Gramin list',
    'Ujjwala gas connection',
    'Sukanya Samriddhi account',
  ];

  queries.forEach((text, i) => {
    list = addRecentQuery(list, {
      id: `q-${i}`,
      text,
      language: 'en',
      source: i % 2 === 0 ? 'voice' : 'transcribe',
      createdAt: `2026-11-27T10:0${i}:00.000Z`,
    });
  });

  assert.equal(list.length, MAX_RECENT_QUERIES);
  assert.equal(list[0].text, 'Sukanya Samriddhi account');
  assert.equal(list[4].text, 'Ayushman Bharat 70+ card');

  // Re-adding an existing query with extra whitespace and different case moves it to top without duplicates
  list = addRecentQuery(list, {
    id: 'q-dup',
    text: '  ration   card RENEWAL  ',
    language: 'hi',
    source: 'voice',
    createdAt: '2026-11-27T11:00:00.000Z',
  });
  assert.equal(list.length, MAX_RECENT_QUERIES);
  assert.equal(list[0].id, 'q-dup');
  assert.equal(list[0].text, 'ration card RENEWAL');
  assert.equal(
    list.filter((item) => item.text.toLowerCase() === 'ration card renewal').length,
    1
  );

  // Removing by ID works cleanly
  list = removeRecentQuery(list, 'q-dup');
  assert.equal(list.length, MAX_RECENT_QUERIES - 1);
  assert.ok(!list.some((item) => item.id === 'q-dup'));
});

test('Wispr Flow maps any detected spoken language safely to supported UI/Firestore LanguageCode', () => {
  assert.equal(mapDetectedLanguageToUiCode('hi-IN'), 'hi');
  assert.equal(mapDetectedLanguageToUiCode('te'), 'te');
  assert.equal(mapDetectedLanguageToUiCode('TA-in'), 'ta');
  assert.equal(mapDetectedLanguageToUiCode('kn', 'en'), 'en');
  assert.equal(mapDetectedLanguageToUiCode('gu-IN', 'hi'), 'hi');
  assert.equal(mapDetectedLanguageToUiCode(undefined, 'mr'), 'mr');
  assert.equal(
    cleanWisprTranscript('  "ನಾನು ಕರ್ನಾಟಕದ   ರೈತ"  '),
    'ನಾನು ಕರ್ನಾಟಕದ ರೈತ'
  );
});

test('Wispr Flow WAV encoder produces valid 16kHz mono 16-bit RIFF WAVE header', () => {
  const input48k = new Float32Array(480);
  for (let i = 0; i < input48k.length; i++) {
    input48k[i] = Math.sin((2 * Math.PI * 440 * i) / 48000);
  }
  const pcm16k = downsampleFloat32(input48k, 48000, 16000);
  assert.equal(pcm16k.length, 160);

  const wav = encodeMono16BitWav(pcm16k, 16000);
  assert.equal(wav.byteLength, 44 + 160 * 2);
  const view = new DataView(wav.buffer);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');
  assert.equal(view.getUint16(22, true), 1); // mono
  assert.equal(view.getUint32(24, true), 16000); // 16kHz
  assert.equal(view.getUint16(34, true), 16); // 16-bit PCM
});



