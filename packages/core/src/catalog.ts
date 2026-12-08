import {
  buildKeepaCsvFromSeries,
  computeSoldDaysFromSeries,
  isbn13ToIsbn10,
} from './keepa.js';
import { calculateBookFees } from './fees.js';
import type {
  AppSettings,
  BindingType,
  BookCategory,
  BookProduct,
  BuyBoxSellerStat,
  DailySalesPoint,
  DashboardTask,
  FbaShipmentBatch,
  InventoryItem,
  PriceAlertRule,
  ProductOffer,
  RefundClaim,
  RemovalOrder,
  RepricerRule,
  ScanHistoryItem,
  SoldTodayRecord,
  TimeSeriesPoint,
  TriggerCondition,
} from './types.js';

export const BOOK_CATEGORIES: BookCategory[] = [
  { id: 'books-root', name: 'Books', parentId: null, itemCount: 28, avgAsr: 184200 },
  { id: 'cs-tech', name: 'Computers & Technology', parentId: 'books-root', itemCount: 6, avgAsr: 42800 },
  { id: 'textbooks-med', name: 'Textbooks & Medicine', parentId: 'books-root', itemCount: 5, avgAsr: 68400 },
  { id: 'business-econ', name: 'Business & Money', parentId: 'books-root', itemCount: 5, avgAsr: 95100 },
  { id: 'science-math', name: 'Science & Mathematics', parentId: 'books-root', itemCount: 4, avgAsr: 145600 },
  { id: 'law-finance', name: 'Law & Accounting', parentId: 'books-root', itemCount: 3, avgAsr: 112000 },
  { id: 'lit-fiction', name: 'Literature & Fiction', parentId: 'books-root', itemCount: 3, avgAsr: 512000 },
  { id: 'art-design', name: 'Arts & Architecture', parentId: 'books-root', itemCount: 2, avgAsr: 235000 },
];

interface BookSeed {
  asin: string;
  isbn13: string;
  upc?: string;
  title: string;
  authors: string[];
  publisher: string;
  year: number;
  binding: BindingType;
  edition?: string;
  categoryId: string;
  categoryPath: string[];
  coverColor: string;
  weightOz: number;
  dims: [number, number, number];
  listCents: number;
  baseNewCents: number;
  baseUsedCents: number;
  baseRank: number;
  volatility: number;
  amazonPresence: 'ALWAYS' | 'INTERMITTENT' | 'NONE';
  restricted?: { newRestricted: boolean; usedRestricted: boolean; code?: string; msg?: string };
  hasDeal?: boolean;
  hasWarehouse?: boolean;
  rating: number;
  reviews: number;
}

const BOOK_SEEDS: BookSeed[] = [
  {
    asin: '1491950358',
    isbn13: '9781491950357',
    upc: '9781491950357',
    title: 'Designing Data-Intensive Applications: Big Ideas Behind Reliable Systems',
    authors: ['Martin Kleppmann'],
    publisher: "O'Reilly Media",
    year: 2017,
    binding: 'Paperback',
    edition: '1st Edition',
    categoryId: 'cs-tech',
    categoryPath: ['Books', 'Computers & Technology', 'Databases'],
    coverColor: '#b91c1c',
    weightOz: 34,
    dims: [9.2, 7.0, 1.4],
    listCents: 6599,
    baseNewCents: 4650,
    baseUsedCents: 3180,
    baseRank: 1850,
    volatility: 0.22,
    amazonPresence: 'INTERMITTENT',
    hasDeal: true,
    hasWarehouse: true,
    rating: 4.8,
    reviews: 4920,
  },
  {
    asin: '0132350882',
    isbn13: '9780132350884',
    title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
    authors: ['Robert C. Martin'],
    publisher: 'Pearson',
    year: 2008,
    binding: 'Paperback',
    categoryId: 'cs-tech',
    categoryPath: ['Books', 'Computers & Technology', 'Software Engineering'],
    coverColor: '#1d4ed8',
    weightOz: 25,
    dims: [9.1, 7.0, 1.1],
    listCents: 5499,
    baseNewCents: 3890,
    baseUsedCents: 2450,
    baseRank: 4200,
    volatility: 0.24,
    amazonPresence: 'ALWAYS',
    rating: 4.7,
    reviews: 6410,
  },
  {
    asin: '0135957052',
    isbn13: '9780135957059',
    title: 'The Pragmatic Programmer: Your Journey to Mastery, 20th Anniversary Edition',
    authors: ['David Thomas', 'Andrew Hunt'],
    publisher: 'Addison-Wesley',
    year: 2019,
    binding: 'Hardcover',
    edition: '2nd Edition',
    categoryId: 'cs-tech',
    categoryPath: ['Books', 'Computers & Technology', 'Software Engineering'],
    coverColor: '#0f766e',
    weightOz: 27,
    dims: [9.3, 7.4, 1.0],
    listCents: 5999,
    baseNewCents: 4299,
    baseUsedCents: 2890,
    baseRank: 6100,
    volatility: 0.2,
    amazonPresence: 'INTERMITTENT',
    hasWarehouse: true,
    rating: 4.8,
    reviews: 3180,
  },
  {
    asin: '026204630X',
    isbn13: '9780262046305',
    title: 'Introduction to Algorithms, Fourth Edition (CLRS)',
    authors: ['Thomas H. Cormen', 'Charles E. Leiserson', 'Ronald L. Rivest'],
    publisher: 'MIT Press',
    year: 2022,
    binding: 'Hardcover',
    edition: '4th Edition',
    categoryId: 'cs-tech',
    categoryPath: ['Books', 'Computers & Technology', 'Algorithms'],
    coverColor: '#1e293b',
    weightOz: 76,
    dims: [9.4, 8.2, 2.3],
    listCents: 13000,
    baseNewCents: 9850,
    baseUsedCents: 7200,
    baseRank: 9800,
    volatility: 0.28,
    amazonPresence: 'INTERMITTENT',
    hasDeal: true,
    rating: 4.7,
    reviews: 1920,
  },
  {
    asin: '1119456339',
    isbn13: '9781119456339',
    title: 'Operating System Concepts, 10th Edition',
    authors: ['Abraham Silberschatz', 'Greg Gagne', 'Peter B. Galvin'],
    publisher: 'Wiley',
    year: 2018,
    binding: 'Paperback',
    edition: '10th Edition',
    categoryId: 'cs-tech',
    categoryPath: ['Books', 'Computers & Technology', 'Operating Systems'],
    coverColor: '#0369a1',
    weightOz: 58,
    dims: [10.0, 8.0, 1.5],
    listCents: 15995,
    baseNewCents: 11800,
    baseUsedCents: 6490,
    baseRank: 34500,
    volatility: 0.35,
    amazonPresence: 'NONE',
    restricted: {
      newRestricted: true,
      usedRestricted: false,
      code: 'APPROVAL_REQUIRED',
      msg: 'New condition requires Publisher invoice approval',
    },
    rating: 4.4,
    reviews: 465,
  },
  {
    asin: '0134685997',
    isbn13: '9780134685991',
    title: 'Effective Java, 3rd Edition',
    authors: ['Joshua Bloch'],
    publisher: 'Addison-Wesley',
    year: 2018,
    binding: 'Paperback',
    edition: '3rd Edition',
    categoryId: 'cs-tech',
    categoryPath: ['Books', 'Computers & Technology', 'Java'],
    coverColor: '#dc2626',
    weightOz: 22,
    dims: [9.0, 7.0, 0.9],
    listCents: 5499,
    baseNewCents: 4100,
    baseUsedCents: 2650,
    baseRank: 18200,
    volatility: 0.25,
    amazonPresence: 'NONE',
    rating: 4.8,
    reviews: 1840,
  },
  {
    asin: '0323555128',
    isbn13: '9780323555128',
    title: 'Robbins & Cotran Pathologic Basis of Disease, 10th Edition',
    authors: ['Vinay Kumar', 'Abul K. Abbas', 'Jon C. Aster'],
    publisher: 'Elsevier',
    year: 2020,
    binding: 'Hardcover',
    edition: '10th Edition',
    categoryId: 'textbooks-med',
    categoryPath: ['Books', 'Textbooks & Medicine', 'Pathology'],
    coverColor: '#7c2d12',
    weightOz: 112,
    dims: [11.1, 8.7, 2.2],
    listCents: 14999,
    baseNewCents: 12100,
    baseUsedCents: 8450,
    baseRank: 24500,
    volatility: 0.3,
    amazonPresence: 'NONE',
    restricted: {
      newRestricted: true,
      usedRestricted: true,
      code: 'APPROVAL_REQUIRED',
      msg: 'Elsevier medical textbook gating requires brand approval',
    },
    rating: 4.8,
    reviews: 740,
  },
  {
    asin: '1451192835',
    isbn13: '9781451192834',
    title: 'Moore Clinically Oriented Anatomy, 8th Edition',
    authors: ['Keith L. Moore', 'Arthur F. Dalley'],
    publisher: 'Wolters Kluwer',
    year: 2017,
    binding: 'Paperback',
    edition: '8th Edition',
    categoryId: 'textbooks-med',
    categoryPath: ['Books', 'Textbooks & Medicine', 'Anatomy'],
    coverColor: '#0284c7',
    weightOz: 89,
    dims: [10.9, 8.4, 1.8],
    listCents: 11299,
    baseNewCents: 7900,
    baseUsedCents: 3890,
    baseRank: 58200,
    volatility: 0.34,
    amazonPresence: 'NONE',
    hasDeal: true,
    rating: 4.7,
    reviews: 920,
  },
  {
    asin: '1260454215',
    isbn13: '9781260454215',
    title: "Harrison's Principles of Internal Medicine, 21st Edition (2-Vol Set)",
    authors: ['Joseph Loscalzo', 'Anthony Fauci', 'Dennis Kasper'],
    publisher: 'McGraw Hill',
    year: 2022,
    binding: 'Hardcover',
    edition: '21st Edition',
    categoryId: 'textbooks-med',
    categoryPath: ['Books', 'Textbooks & Medicine', 'Internal Medicine'],
    coverColor: '#991b1b',
    weightOz: 176,
    dims: [11.3, 8.9, 4.4],
    listCents: 26500,
    baseNewCents: 19800,
    baseUsedCents: 14200,
    baseRank: 31400,
    volatility: 0.27,
    amazonPresence: 'INTERMITTENT',
    rating: 4.8,
    reviews: 512,
  },
  {
    asin: '032365441X',
    isbn13: '9780323654418',
    title: 'Guyton and Hall Textbook of Medical Physiology, 14th Edition',
    authors: ['John E. Hall', 'Michael E. Hall'],
    publisher: 'Elsevier',
    year: 2020,
    binding: 'Hardcover',
    edition: '14th Edition',
    categoryId: 'textbooks-med',
    categoryPath: ['Books', 'Textbooks & Medicine', 'Physiology'],
    coverColor: '#0f172a',
    weightOz: 82,
    dims: [11.0, 8.6, 1.9],
    listCents: 12999,
    baseNewCents: 9900,
    baseUsedCents: 5950,
    baseRank: 46800,
    volatility: 0.29,
    amazonPresence: 'NONE',
    rating: 4.7,
    reviews: 635,
  },
  {
    asin: '1975179129',
    isbn13: '9781975179120',
    title: 'Lippincott Illustrated Reviews: Pharmacology, 8th Edition',
    authors: ['Karen Whalen'],
    publisher: 'Lippincott',
    year: 2022,
    binding: 'Paperback',
    categoryId: 'textbooks-med',
    categoryPath: ['Books', 'Textbooks & Medicine', 'Pharmacology'],
    coverColor: '#059669',
    weightOz: 54,
    dims: [10.8, 8.3, 1.1],
    listCents: 8499,
    baseNewCents: 6750,
    baseUsedCents: 4490,
    baseRank: 39400,
    volatility: 0.26,
    amazonPresence: 'INTERMITTENT',
    hasWarehouse: true,
    rating: 4.7,
    reviews: 310,
  },
  {
    asin: '0060555661',
    isbn13: '9780060555665',
    title: 'The Intelligent Investor: The Definitive Book on Value Investing',
    authors: ['Benjamin Graham', 'Jason Zweig'],
    publisher: 'Harper Business',
    year: 2006,
    binding: 'Paperback',
    categoryId: 'business-econ',
    categoryPath: ['Books', 'Business & Money', 'Investing'],
    coverColor: '#1e3a8a',
    weightOz: 22,
    dims: [8.0, 5.3, 1.4],
    listCents: 2499,
    baseNewCents: 1640,
    baseUsedCents: 1090,
    baseRank: 920,
    volatility: 0.18,
    amazonPresence: 'ALWAYS',
    rating: 4.7,
    reviews: 21450,
  },
  {
    asin: '1591846447',
    isbn13: '9781591846444',
    title: 'Zero to One: Notes on Startups, or How to Build the Future',
    authors: ['Peter Thiel', 'Blake Masters'],
    publisher: 'Crown Currency',
    year: 2014,
    binding: 'Hardcover',
    categoryId: 'business-econ',
    categoryPath: ['Books', 'Business & Money', 'Entrepreneurship'],
    coverColor: '#1d4ed8',
    weightOz: 14,
    dims: [8.5, 5.7, 0.8],
    listCents: 2800,
    baseNewCents: 1850,
    baseUsedCents: 1120,
    baseRank: 3200,
    volatility: 0.21,
    amazonPresence: 'ALWAYS',
    rating: 4.6,
    reviews: 13800,
  },
  {
    asin: '1119425689',
    isbn13: '9781119425687',
    title: 'Valuation: Measuring and Managing the Value of Companies, 7th Edition',
    authors: ['Tim Koller', 'Marc Goedhart', 'David Wessels'],
    publisher: 'Wiley',
    year: 2020,
    binding: 'Hardcover',
    edition: '7th Edition',
    categoryId: 'business-econ',
    categoryPath: ['Books', 'Business & Money', 'Corporate Finance'],
    coverColor: '#0f172a',
    weightOz: 52,
    dims: [9.4, 7.2, 1.9],
    listCents: 11500,
    baseNewCents: 8400,
    baseUsedCents: 5250,
    baseRank: 28400,
    volatility: 0.25,
    amazonPresence: 'NONE',
    hasDeal: true,
    rating: 4.7,
    reviews: 440,
  },
  {
    asin: '0307887898',
    isbn13: '9780307887894',
    title: 'The Lean Startup: How Constant Innovation Creates Radically Successful Businesses',
    authors: ['Eric Ries'],
    publisher: 'Crown Currency',
    year: 2011,
    binding: 'Hardcover',
    categoryId: 'business-econ',
    categoryPath: ['Books', 'Business & Money', 'Management'],
    coverColor: '#0284c7',
    weightOz: 17,
    dims: [8.5, 5.8, 1.1],
    listCents: 2999,
    baseNewCents: 1920,
    baseUsedCents: 990,
    baseRank: 5400,
    volatility: 0.19,
    amazonPresence: 'ALWAYS',
    rating: 4.5,
    reviews: 9230,
  },
  {
    asin: '0984782850',
    isbn13: '9780984782857',
    title: 'Cracking the Coding Interview, 6th Edition',
    authors: ['Gayle Laakmann McDowell'],
    publisher: 'CareerCup',
    year: 2015,
    binding: 'Paperback',
    edition: '6th Edition',
    categoryId: 'business-econ',
    categoryPath: ['Books', 'Business & Money', 'Job Hunting'],
    coverColor: '#15803d',
    weightOz: 38,
    dims: [9.0, 6.0, 1.6],
    listCents: 3995,
    baseNewCents: 3150,
    baseUsedCents: 2190,
    baseRank: 11400,
    volatility: 0.24,
    amazonPresence: 'NONE',
    rating: 4.7,
    reviews: 8650,
  },
  {
    asin: '1285741552',
    isbn13: '9781285741550',
    title: 'Calculus: Early Transcendentals, 8th Edition',
    authors: ['James Stewart'],
    publisher: 'Cengage Learning',
    year: 2015,
    binding: 'Hardcover',
    edition: '8th Edition',
    categoryId: 'science-math',
    categoryPath: ['Books', 'Science & Mathematics', 'Calculus'],
    coverColor: '#7e22ce',
    weightOz: 96,
    dims: [10.3, 8.7, 2.0],
    listCents: 31995,
    baseNewCents: 14500,
    baseUsedCents: 4850,
    baseRank: 64200,
    volatility: 0.38,
    amazonPresence: 'NONE',
    hasDeal: true,
    rating: 4.4,
    reviews: 1290,
  },
  {
    asin: '0980232716',
    isbn13: '9780980232714',
    title: 'Introduction to Linear Algebra, 5th Edition',
    authors: ['Gilbert Strang'],
    publisher: 'Wellesley-Cambridge Press',
    year: 2016,
    binding: 'Hardcover',
    edition: '5th Edition',
    categoryId: 'science-math',
    categoryPath: ['Books', 'Science & Mathematics', 'Linear Algebra'],
    coverColor: '#b45309',
    weightOz: 44,
    dims: [9.4, 7.6, 1.3],
    listCents: 9800,
    baseNewCents: 8200,
    baseUsedCents: 5150,
    baseRank: 31200,
    volatility: 0.27,
    amazonPresence: 'NONE',
    rating: 4.5,
    reviews: 690,
  },
  {
    asin: '1465475931',
    isbn13: '9781465475930',
    title: 'The Astronomy Book: Big Ideas Simply Explained',
    authors: ['DK Publishing'],
    publisher: 'DK',
    year: 2017,
    binding: 'Hardcover',
    categoryId: 'science-math',
    categoryPath: ['Books', 'Science & Mathematics', 'Astronomy'],
    coverColor: '#1e1b4b',
    weightOz: 41,
    dims: [9.3, 7.8, 1.1],
    listCents: 2800,
    baseNewCents: 1890,
    baseUsedCents: 1280,
    baseRank: 44500,
    volatility: 0.22,
    amazonPresence: 'INTERMITTENT',
    rating: 4.8,
    reviews: 1920,
  },
  {
    asin: '0201896834',
    isbn13: '9780201896831',
    title: 'The Art of Computer Programming, Vol. 1: Fundamental Algorithms',
    authors: ['Donald E. Knuth'],
    publisher: 'Addison-Wesley',
    year: 1997,
    binding: 'Hardcover',
    edition: '3rd Edition',
    categoryId: 'science-math',
    categoryPath: ['Books', 'Science & Mathematics', 'Discrete Math'],
    coverColor: '#334155',
    weightOz: 42,
    dims: [9.5, 6.6, 1.5],
    listCents: 7999,
    baseNewCents: 6390,
    baseUsedCents: 3950,
    baseRank: 48900,
    volatility: 0.25,
    amazonPresence: 'INTERMITTENT',
    rating: 4.8,
    reviews: 540,
  },
  {
    asin: '0314266143',
    isbn13: '9780314266149',
    title: "Black's Law Dictionary, 11th Edition",
    authors: ['Bryan A. Garner'],
    publisher: 'Thomson West',
    year: 2019,
    binding: 'Hardcover',
    edition: '11th Edition',
    categoryId: 'law-finance',
    categoryPath: ['Books', 'Law & Accounting', 'Dictionaries'],
    coverColor: '#7f1d1d',
    weightOz: 88,
    dims: [10.4, 7.6, 2.7],
    listCents: 9995,
    baseNewCents: 8450,
    baseUsedCents: 5890,
    baseRank: 21500,
    volatility: 0.21,
    amazonPresence: 'INTERMITTENT',
    hasWarehouse: true,
    rating: 4.8,
    reviews: 1580,
  },
  {
    asin: '1454886390',
    isbn13: '9781454886396',
    title: 'Examples & Explanations for Civil Procedure, 8th Edition',
    authors: ['Joseph W. Glannon'],
    publisher: 'Aspen Publishing',
    year: 2018,
    binding: 'Paperback',
    edition: '8th Edition',
    categoryId: 'law-finance',
    categoryPath: ['Books', 'Law & Accounting', 'Civil Procedure'],
    coverColor: '#4338ca',
    weightOz: 38,
    dims: [10.0, 7.0, 1.3],
    listCents: 6895,
    baseNewCents: 5200,
    baseUsedCents: 2980,
    baseRank: 112000,
    volatility: 0.36,
    amazonPresence: 'NONE',
    rating: 4.7,
    reviews: 410,
  },
  {
    asin: '1647082757',
    isbn13: '9781647082758',
    title: 'The Bluebook: A Uniform System of Citation, 21st Edition',
    authors: ['Columbia Law Review', 'Harvard Law Review'],
    publisher: 'Harvard Law Review Assoc',
    year: 2020,
    binding: 'Spiral-bound',
    edition: '21st Edition',
    categoryId: 'law-finance',
    categoryPath: ['Books', 'Law & Accounting', 'Legal Reference'],
    coverColor: '#1e40af',
    weightOz: 19,
    dims: [8.5, 5.5, 0.9],
    listCents: 4600,
    baseNewCents: 4150,
    baseUsedCents: 2490,
    baseRank: 19600,
    volatility: 0.29,
    amazonPresence: 'NONE',
    rating: 4.7,
    reviews: 1150,
  },
  {
    asin: '0307277674',
    isbn13: '9780307277671',
    title: 'The Road',
    authors: ['Cormac McCarthy'],
    publisher: 'Vintage',
    year: 2006,
    binding: 'Paperback',
    categoryId: 'lit-fiction',
    categoryPath: ['Books', 'Literature & Fiction', 'Contemporary'],
    coverColor: '#52525b',
    weightOz: 9,
    dims: [8.0, 5.2, 0.7],
    listCents: 1700,
    baseNewCents: 1099,
    baseUsedCents: 580,
    baseRank: 3400,
    volatility: 0.16,
    amazonPresence: 'ALWAYS',
    rating: 4.6,
    reviews: 19200,
  },
  {
    asin: '081298160X',
    isbn13: '9780812981605',
    title: 'The Power of Habit: Why We Do What We Do in Life and Business',
    authors: ['Charles Duhigg'],
    publisher: 'Random House',
    year: 2014,
    binding: 'Paperback',
    categoryId: 'lit-fiction',
    categoryPath: ['Books', 'Literature & Fiction', 'Essays'],
    coverColor: '#eab308',
    weightOz: 12,
    dims: [8.0, 5.2, 0.9],
    listCents: 1800,
    baseNewCents: 1150,
    baseUsedCents: 615,
    baseRank: 6800,
    volatility: 0.18,
    amazonPresence: 'ALWAYS',
    rating: 4.6,
    reviews: 16400,
  },
  {
    asin: '0874775175',
    isbn13: '9780874775174',
    title: 'Outdated Niche Symposium Proceedings (1992 Print Monograph)',
    authors: ['Dr. H. Miller'],
    publisher: 'Tarcher Archive',
    year: 1992,
    binding: 'Paperback',
    categoryId: 'lit-fiction',
    categoryPath: ['Books', 'Literature & Fiction', 'Criticism'],
    coverColor: '#78716c',
    weightOz: 15,
    dims: [8.5, 5.5, 0.8],
    listCents: 2495,
    baseNewCents: 1495,
    baseUsedCents: 749,
    baseRank: 2850000,
    volatility: 0.12,
    amazonPresence: 'NONE',
    rating: 3.9,
    reviews: 7,
  },
  {
    asin: '030005579X',
    isbn13: '9780300055795',
    title: 'Interaction of Color: 50th Anniversary Edition',
    authors: ['Josef Albers'],
    publisher: 'Yale University Press',
    year: 2013,
    binding: 'Paperback',
    categoryId: 'art-design',
    categoryPath: ['Books', 'Arts & Architecture', 'Color Theory'],
    coverColor: '#ea580c',
    weightOz: 18,
    dims: [9.2, 6.2, 0.7],
    listCents: 2295,
    baseNewCents: 1790,
    baseUsedCents: 1240,
    baseRank: 8400,
    volatility: 0.22,
    amazonPresence: 'INTERMITTENT',
    hasDeal: true,
    rating: 4.8,
    reviews: 2410,
  },
  {
    asin: '0961392142',
    isbn13: '9780961392147',
    title: 'The Visual Display of Quantitative Information, 2nd Edition',
    authors: ['Edward R. Tufte'],
    publisher: 'Graphics Press',
    year: 2001,
    binding: 'Hardcover',
    edition: '2nd Edition',
    categoryId: 'art-design',
    categoryPath: ['Books', 'Arts & Architecture', 'Graphic Design'],
    coverColor: '#047857',
    weightOz: 31,
    dims: [10.8, 8.7, 0.8],
    listCents: 4400,
    baseNewCents: 3850,
    baseUsedCents: 2690,
    baseRank: 24100,
    volatility: 0.2,
    amazonPresence: 'NONE',
    rating: 4.8,
    reviews: 1890,
  },
];

function deterministicRand(seedNum: number): () => number {
  let state = seedNum >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function generate365DaySeries(seed: BookSeed, index: number, anchorMs: number): TimeSeriesPoint[] {
  const rand = deterministicRand(index * 7919 + 4242);
  const points: TimeSeriesPoint[] = [];
  const totalDays = 365;
  const stepDays = 2; // 183 points over 365 days

  let rank = seed.baseRank;
  let newPrice = seed.baseNewCents;
  let usedPrice = seed.baseUsedCents;
  let offerNew = 4 + Math.floor(rand() * 8);
  let offerUsed = 6 + Math.floor(rand() * 22);
  let reviewCount = Math.max(5, Math.round(seed.reviews * 0.84));

  for (let d = totalDays; d >= 0; d -= stepDays) {
    const ts = anchorMs - d * 86_400_000;
    const wave = Math.sin((totalDays - d) / 14 + index);

    // Textbook semester surges (Aug/Sep & Jan)
    const isPeakTextbook = seed.categoryId === 'textbooks-med' && (d % 160 < 28);
    const rankFactor = isPeakTextbook ? 0.45 : 1;

    // Simulate sales rank drops (sales events!) vs drift upward
    const dropRoll = rand();
    const saleProb =
      seed.baseRank < 10_000
        ? 0.88
        : seed.baseRank < 60_000
          ? 0.68
          : seed.baseRank < 200_000
            ? 0.44
            : 0.06;

    if (dropRoll < saleProb) {
      rank = Math.max(120, Math.round(rank * (0.55 + rand() * 0.35)));
    } else {
      rank = Math.min(4_500_000, Math.round(rank * (1.06 + rand() * 0.14)));
    }
    rank = Math.round((rank * 0.65 + seed.baseRank * rankFactor * 0.35) * (0.85 + rand() * 0.3));

    newPrice = Math.max(
      Math.round(seed.baseNewCents * 0.62),
      Math.round(seed.baseNewCents * (1 + wave * seed.volatility * 0.4 + (rand() - 0.5) * 0.1))
    );
    usedPrice = Math.max(
      Math.round(seed.baseUsedCents * 0.58),
      Math.round(seed.baseUsedCents * (1 + wave * seed.volatility * 0.45 + (rand() - 0.5) * 0.12))
    );

    // Apply recent drop if seed.hasDeal
    if (seed.hasDeal && d <= 10) {
      newPrice = Math.round(seed.baseNewCents * 0.68);
      usedPrice = Math.round(seed.baseUsedCents * 0.72);
    }

    let amazonCents: number | null = null;
    if (seed.amazonPresence === 'ALWAYS') {
      amazonCents = newPrice;
    } else if (seed.amazonPresence === 'INTERMITTENT') {
      const amzInStock = Math.sin((totalDays - d) / 22 + index * 1.3) > -0.1;
      if (amzInStock) amazonCents = Math.round(newPrice * 0.98);
    }

    const fbaNew = newPrice + Math.round(rand() * 250);
    const fbmNew = newPrice - Math.round(rand() * 140);
    const usedLikeNew = Math.round(usedPrice * 1.24);
    const usedVeryGood = Math.round(usedPrice * 1.11);
    const usedGood = usedPrice;
    const usedAcceptable = Math.max(399, Math.round(usedPrice * 0.84));
    const buyBoxCents = amazonCents ?? fbaNew;
    const buyBoxUsedCents = Math.round(usedPrice * 1.08);
    const warehouseCents =
      seed.hasWarehouse && d % 24 < 12 ? Math.round(newPrice * 0.78) : null;
    const lightningDealCents =
      seed.hasDeal && d >= 4 && d <= 8 ? Math.round(newPrice * 0.76) : null;

    if (rand() > 0.7) offerNew = Math.max(1, offerNew + (rand() > 0.5 ? 1 : -1));
    if (rand() > 0.65) offerUsed = Math.max(1, offerUsed + (rand() > 0.5 ? 1 : -1));
    reviewCount = Math.min(seed.reviews, reviewCount + Math.round(rand() * 3));

    const fbaShare = Math.max(1, Math.round(offerNew * 0.45));
    points.push({
      ts,
      amazonCents,
      newCents: Math.min(fbaNew, fbmNew),
      newFbaCents: fbaNew,
      newFbmCents: fbmNew,
      usedCents: usedAcceptable,
      usedLikeNewCents: usedLikeNew,
      usedVeryGoodCents: usedVeryGood,
      usedGoodCents: usedGood,
      usedAcceptableCents: usedAcceptable,
      buyBoxCents,
      buyBoxUsedCents,
      listPriceCents: seed.listCents,
      warehouseCents,
      lightningDealCents,
      salesRank: rank,
      countNew: offerNew,
      countUsed: offerUsed,
      countNewFba: fbaShare,
      countNewFbm: Math.max(0, offerNew - fbaShare),
      rating: seed.rating,
      reviewCount,
    });
  }

  return points;
}

function generateOffers(seed: BookSeed, latest: TimeSeriesPoint, index: number): ProductOffer[] {
  const offers: ProductOffer[] = [];
  if (latest.amazonCents !== null) {
    offers.push({
      id: `${seed.asin}-amz`,
      sellerId: 'ATVPDKIKX0DER',
      sellerName: 'Amazon.com',
      condition: 'NEW',
      channel: 'FBA',
      priceCents: latest.amazonCents,
      shippingCents: 0,
      stockQty: 45,
      feedbackRating: 100,
      feedbackCount: 500000,
      isAmazon: true,
      isBuyBoxWinner: true,
      isJustLaunched: false,
      conditionNote: 'Ships from and sold by Amazon.com',
    });
  }

  const sellerPool = [
    { id: 'A2R2RITFY60Q41', name: 'Apex Book Vault', rating: 99, count: 14820, channel: 'FBA' as const },
    { id: 'A3K8L9MZ110XRP', name: 'ThriftReads Direct', rating: 97, count: 8410, channel: 'FBA' as const },
    { id: 'A19F4M2PQ90WZT', name: 'BookPulse Seller (You)', rating: 99, count: 2150, channel: 'FBA' as const },
    { id: 'A21N5K0P77UVBC', name: 'CampusText Exchange', rating: 96, count: 3120, channel: 'FBM' as const },
    { id: 'A99JLNEW001234', name: 'QuickDeals88', rating: 78, count: 4, channel: 'FBM' as const },
    { id: 'A31Z8V7M21QWER', name: 'MidwestPaperback', rating: 94, count: 1450, channel: 'FBM' as const },
  ];

  const newBase = latest.newFbaCents ?? seed.baseNewCents;
  offers.push({
    id: `${seed.asin}-new-1`,
    sellerId: sellerPool[0].id,
    sellerName: sellerPool[0].name,
    condition: 'NEW',
    channel: 'FBA',
    priceCents: newBase,
    shippingCents: 0,
    stockQty: 12,
    feedbackRating: sellerPool[0].rating,
    feedbackCount: sellerPool[0].count,
    isAmazon: false,
    isBuyBoxWinner: latest.amazonCents === null,
    isJustLaunched: false,
    conditionNote: 'Brand New sealed copy. Fast Prime shipping.',
  });

  offers.push({
    id: `${seed.asin}-used-vg`,
    sellerId: sellerPool[1].id,
    sellerName: sellerPool[1].name,
    condition: 'USED_VERY_GOOD',
    channel: 'FBA',
    priceCents: latest.usedVeryGoodCents ?? seed.baseUsedCents + 300,
    shippingCents: 0,
    stockQty: 4,
    feedbackRating: sellerPool[1].rating,
    feedbackCount: sellerPool[1].count,
    isAmazon: false,
    isBuyBoxWinner: false,
    isJustLaunched: false,
    conditionNote: 'Clean pages, minimal shelf wear, no highlighting.',
  });

  offers.push({
    id: `${seed.asin}-used-gd-fbm`,
    sellerId: sellerPool[3].id,
    sellerName: sellerPool[3].name,
    condition: 'USED_GOOD',
    channel: 'FBM',
    priceCents: Math.max(299, (latest.usedGoodCents ?? seed.baseUsedCents) - 399),
    shippingCents: 399,
    stockQty: 3,
    feedbackRating: sellerPool[3].rating,
    feedbackCount: sellerPool[3].count,
    isAmazon: false,
    isBuyBoxWinner: false,
    isJustLaunched: false,
    conditionNote: 'Good condition copy. Ships within 24h from Ohio.',
  });

  if (index % 2 === 0) {
    offers.push({
      id: `${seed.asin}-just-launched`,
      sellerId: sellerPool[4].id,
      sellerName: sellerPool[4].name,
      condition: 'USED_ACCEPTABLE',
      channel: 'FBM',
      priceCents: Math.max(199, (latest.usedAcceptableCents ?? seed.baseUsedCents) - 550),
      shippingCents: 399,
      stockQty: 1,
      feedbackRating: sellerPool[4].rating,
      feedbackCount: sellerPool[4].count,
      isAmazon: false,
      isBuyBoxWinner: false,
      isJustLaunched: true,
      conditionNote: 'Just launched seller — ignored by smart repricer rules',
    });
  }

  offers.push({
    id: `${seed.asin}-used-ln`,
    sellerId: sellerPool[5].id,
    sellerName: sellerPool[5].name,
    condition: 'USED_LIKE_NEW',
    channel: 'FBM',
    priceCents: Math.max(499, (latest.usedLikeNewCents ?? seed.baseUsedCents + 500) - 399),
    shippingCents: 399,
    stockQty: 2,
    feedbackRating: sellerPool[5].rating,
    feedbackCount: sellerPool[5].count,
    isAmazon: false,
    isBuyBoxWinner: false,
    isJustLaunched: false,
    conditionNote: 'Crisp unread spine.',
  });

  return offers.sort((a, b) => a.priceCents + a.shippingCents - (b.priceCents + b.shippingCents));
}

function generateBuyBoxStats(seed: BookSeed, offers: ProductOffer[]): BuyBoxSellerStat[] {
  const hasAmazon = offers.some((o) => o.isAmazon);
  if (hasAmazon) {
    return [
      {
        sellerId: 'ATVPDKIKX0DER',
        sellerName: 'Amazon.com',
        channel: 'FBA',
        isAmazon: true,
        share30d: seed.amazonPresence === 'ALWAYS' ? 92 : 54,
        share90d: seed.amazonPresence === 'ALWAYS' ? 90 : 58,
        share180d: seed.amazonPresence === 'ALWAYS' ? 88 : 61,
        avgPriceCents: seed.baseNewCents,
        lastWonMinutesAgo: 4,
      },
      {
        sellerId: 'A2R2RITFY60Q41',
        sellerName: 'Apex Book Vault',
        channel: 'FBA',
        isAmazon: false,
        share30d: seed.amazonPresence === 'ALWAYS' ? 5 : 28,
        share90d: seed.amazonPresence === 'ALWAYS' ? 7 : 25,
        share180d: seed.amazonPresence === 'ALWAYS' ? 8 : 22,
        avgPriceCents: seed.baseNewCents + 120,
        lastWonMinutesAgo: 410,
      },
      {
        sellerId: 'A19F4M2PQ90WZT',
        sellerName: 'BookPulse Seller (You)',
        channel: 'FBA',
        isAmazon: false,
        share30d: seed.amazonPresence === 'ALWAYS' ? 3 : 18,
        share90d: seed.amazonPresence === 'ALWAYS' ? 3 : 17,
        share180d: seed.amazonPresence === 'ALWAYS' ? 4 : 17,
        avgPriceCents: seed.baseNewCents + 80,
        lastWonMinutesAgo: 980,
      },
    ];
  }

  return [
    {
      sellerId: 'A2R2RITFY60Q41',
      sellerName: 'Apex Book Vault',
      channel: 'FBA',
      isAmazon: false,
      share30d: 44,
      share90d: 41,
      share180d: 39,
      avgPriceCents: seed.baseNewCents,
      lastWonMinutesAgo: 18,
    },
    {
      sellerId: 'A19F4M2PQ90WZT',
      sellerName: 'BookPulse Seller (You)',
      channel: 'FBA',
      isAmazon: false,
      share30d: 33,
      share90d: 34,
      share180d: 35,
      avgPriceCents: seed.baseNewCents - 40,
      lastWonMinutesAgo: 62,
    },
    {
      sellerId: 'A3K8L9MZ110XRP',
      sellerName: 'ThriftReads Direct',
      channel: 'FBA',
      isAmazon: false,
      share30d: 16,
      share90d: 18,
      share180d: 19,
      avgPriceCents: seed.baseUsedCents + 250,
      lastWonMinutesAgo: 320,
    },
    {
      sellerId: 'A21N5K0P77UVBC',
      sellerName: 'CampusText Exchange',
      channel: 'FBM',
      isAmazon: false,
      share30d: 7,
      share90d: 7,
      share180d: 7,
      avgPriceCents: seed.baseUsedCents,
      lastWonMinutesAgo: 1840,
    },
  ];
}

export function buildSeedCatalog(anchorMs = Date.UTC(2026, 11, 1, 10, 0, 0)): BookProduct[] {
  return BOOK_SEEDS.map((seed, idx) => {
    const series = generate365DaySeries(seed, idx, anchorMs);
    const keepaCsv = buildKeepaCsvFromSeries(series);
    const latest = series[series.length - 1];
    const point180 = series.filter((pt) => pt.ts >= anchorMs - 180 * 86_400_000);
    const point90 = series.filter((pt) => pt.ts >= anchorMs - 90 * 86_400_000);
    const point30 = series.filter((pt) => pt.ts >= anchorMs - 30 * 86_400_000);
    const point7 = series.filter((pt) => pt.ts >= anchorMs - 7 * 86_400_000);

    const avg = (vals: number[]) =>
      vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;

    const asr6m = avg(point180.map((p) => p.salesRank ?? seed.baseRank));
    const soldDays6m = computeSoldDaysFromSeries(series, 180);
    const avgBuyBoxNew6mCents = avg(point180.map((p) => p.buyBoxCents ?? seed.baseNewCents));
    const avgBuyBoxUsed6mCents = avg(point180.map((p) => p.buyBoxUsedCents ?? seed.baseUsedCents));

    const amzOosCount = point90.filter((p) => p.amazonCents === null).length;
    const amazonOosPct90d =
      point90.length > 0 ? Math.round((amzOosCount / point90.length) * 100) : 100;

    const avg7d = avg(point7.map((p) => p.buyBoxCents ?? seed.baseNewCents));
    const avg30d = avg(point30.map((p) => p.buyBoxCents ?? seed.baseNewCents));
    const curBuyBox = latest.buyBoxCents ?? seed.baseNewCents;
    const dropPct7d = avg7d > 0 ? Math.max(0, Math.round(((avg7d - curBuyBox) / avg7d) * 100)) : 0;
    const dropPct30d = avg30d > 0 ? Math.max(0, Math.round(((avg30d - curBuyBox) / avg30d) * 100)) : 0;

    const offers = generateOffers(seed, latest, idx);
    const buyBoxStats = generateBuyBoxStats(seed, offers);
    const eScore = Math.min(
      100,
      Math.max(4, Math.round((soldDays6m / 180) * 70 + (asr6m < 50_000 ? 30 : asr6m < 250_000 ? 15 : 2)))
    );

    return {
      asin: seed.asin,
      isbn10: isbn13ToIsbn10(seed.isbn13) ?? seed.asin,
      isbn13: seed.isbn13,
      upc: seed.upc,
      title: seed.title,
      authors: seed.authors,
      publisher: seed.publisher,
      publicationYear: seed.year,
      binding: seed.binding,
      edition: seed.edition,
      categoryId: seed.categoryId,
      categoryPath: seed.categoryPath,
      coverColor: seed.coverColor,
      weightOz: seed.weightOz,
      dimensionsIn: { length: seed.dims[0], width: seed.dims[1], height: seed.dims[2] },
      listPriceCents: seed.listCents,
      tradeInCents: seed.baseUsedCents > 3500 ? Math.round(seed.baseUsedCents * 0.42) : null,
      rating: seed.rating,
      reviewCount: seed.reviews,
      currentRank: latest.salesRank ?? seed.baseRank,
      asr6m,
      soldDays6m,
      eScore,
      avgBuyBoxNew6mCents,
      avgBuyBoxUsed6mCents,
      amazonOosPct90d,
      dropPct7d: seed.hasDeal ? Math.max(24, dropPct7d) : dropPct7d,
      dropPct30d: seed.hasDeal ? Math.max(28, dropPct30d) : dropPct30d,
      restrictions: seed.restricted
        ? {
            newRestricted: seed.restricted.newRestricted,
            usedRestricted: seed.restricted.usedRestricted,
            reasonCode: seed.restricted.code,
            reasonMessage: seed.restricted.msg,
          }
        : { newRestricted: false, usedRestricted: false },
      offers,
      buyBoxStats,
      series,
      keepaCsv,
    };
  });
}

export const DEFAULT_SETTINGS: AppSettings = {
  storeName: 'BookPulse Store',
  dataMode: 'demo',
  offlineDbMode: false,
  offlineDbSyncedAt: '2026-12-01T08:00:00.000Z',
  globalPayoutLimitCents: 400, // $4.00 minimum net payout floor
  defaultBuyCostCents: 300, // $3.00 default thrift/library cost
  inboundPerLbCents: 55, // $0.55/lb FBA inbound freight
  prepFeeCents: 20, // $0.20/unit polybag/label prep
  fbmShippingChargeCents: 399, // $3.99 Amazon media shipping credit
  fbmShippingCostCents: 463, // USPS Media Mail estimate
  peakStorageSeason: false,
  spApi: {
    environment: 'sandbox',
    region: 'NA',
    marketplaceId: 'ATVPDKIKX0DER',
    sellerId: 'A19F4M2PQ90WZT',
    clientId: '',
    hasClientSecret: false,
    hasRefreshToken: false,
  },
  keepa: {
    domainId: 1,
    hasApiKey: false,
    tokensLeft: 1200,
    refillRatePerMin: 20,
  },
};

export const DEFAULT_TRIGGERS: TriggerCondition[] = [
  {
    id: 'trg-tier1-fba-used',
    name: 'Tier 1: Fast Textbook / Tech (FBA Used)',
    enabled: true,
    minRank: 1,
    maxRank: 150_000,
    minSoldDays6m: 20,
    minProfitCents: 500,
    minRoiPct: 75,
    maxBuyCostCents: 3500,
    allowAmazonOnListing: true,
    targetChannel: 'FBA',
    targetCondition: 'USED',
    verdictOnMatch: 'STRONG_BUY',
  },
  {
    id: 'trg-tier2-mid-fba',
    name: 'Tier 2: Steady Mid-Rank (FBA Used)',
    enabled: true,
    minRank: 1,
    maxRank: 650_000,
    minSoldDays6m: 10,
    minProfitCents: 400,
    minRoiPct: 50,
    maxBuyCostCents: 1500,
    allowAmazonOnListing: true,
    targetChannel: 'FBA',
    targetCondition: 'USED',
    verdictOnMatch: 'BUY',
  },
  {
    id: 'trg-tier3-fbm',
    name: 'Tier 3: High-Value Merchant Fulfilled (FBM)',
    enabled: true,
    minRank: 1,
    maxRank: 800_000,
    minSoldDays6m: 8,
    minProfitCents: 800,
    minRoiPct: 60,
    maxBuyCostCents: 2500,
    allowAmazonOnListing: true,
    targetChannel: 'FBM',
    targetCondition: 'USED',
    verdictOnMatch: 'BUY',
  },
  {
    id: 'trg-new-arb',
    name: 'New Condition Arbitrage',
    enabled: true,
    minRank: 1,
    maxRank: 100_000,
    minSoldDays6m: 18,
    minProfitCents: 600,
    minRoiPct: 40,
    maxBuyCostCents: 6000,
    allowAmazonOnListing: false,
    targetChannel: 'FBA',
    targetCondition: 'NEW',
    verdictOnMatch: 'STRONG_BUY',
  },
];

export const DEFAULT_REPRICER_RULES: RepricerRule[] = [
  {
    id: 'rule-fast-movers',
    name: 'Fast Movers (ASR < 100k) — Push Buy Box Up',
    enabled: true,
    asrMin: 1,
    asrMax: 100_000,
    strategy: 'PUSH_BUY_BOX_UP',
    beatByCents: 0,
    pushUpCents: 125,
    ignoreFeedbackBelowPct: 90,
    ignoreFeedbackCountBelow: 20,
    ignoreJustLaunched: true,
    whenAmazonOnListing: 'GO_ABOVE',
    respectGlobalPayoutLimit: true,
    defaultMarkupFloorPct: 120,
    defaultMarkupCeilingPct: 350,
  },
  {
    id: 'rule-medium-velocity',
    name: 'Medium Velocity (100k–500k) — Match Lowest FBA',
    enabled: true,
    asrMin: 100_001,
    asrMax: 500_000,
    strategy: 'MATCH_BUY_BOX',
    beatByCents: 1,
    pushUpCents: 50,
    ignoreFeedbackBelowPct: 88,
    ignoreFeedbackCountBelow: 10,
    ignoreJustLaunched: true,
    whenAmazonOnListing: 'MATCH',
    respectGlobalPayoutLimit: true,
    defaultMarkupFloorPct: 110,
    defaultMarkupCeilingPct: 300,
  },
  {
    id: 'rule-long-tail',
    name: 'Long Tail (> 500k) — Beat Lowest FBA/FBM Safely',
    enabled: true,
    asrMin: 500_001,
    asrMax: 10_000_000,
    strategy: 'BEAT_LOWEST_FBA',
    beatByCents: 25,
    pushUpCents: 0,
    ignoreFeedbackBelowPct: 85,
    ignoreFeedbackCountBelow: 5,
    ignoreJustLaunched: true,
    whenAmazonOnListing: 'IGNORE',
    respectGlobalPayoutLimit: true,
    defaultMarkupFloorPct: 105,
    defaultMarkupCeilingPct: 260,
  },
];

export function buildSeedInventory(products: BookProduct[]): InventoryItem[] {
  const byAsin = new Map(products.map((p) => [p.asin, p]));
  const pick = (asin: string) => byAsin.get(asin) ?? products[0];

  const rows: Array<{
    sku: string;
    asin: string;
    cond: InventoryItem['condition'];
    channel: 'FBA' | 'FBM';
    status: InventoryItem['status'];
    qty: [number, number, number];
    cost: number;
    price: number;
    min: number;
    max: number;
    shelf: string;
    age: number;
    holdsBb: boolean;
    rule: string;
    lock?: boolean;
    suppressed?: boolean;
    channels?: InventoryItem['marketplaces'];
  }> = [
    { sku: 'BP-DDIA-001', asin: '1491950358', cond: 'USED_VERY_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [3, 1, 0], cost: 800, price: 3490, min: 2200, max: 5200, shelf: 'FBA-IND4', age: 18, holdsBb: true, rule: 'rule-fast-movers' },
    { sku: 'BP-CLNC-002', asin: '0132350882', cond: 'USED_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [2, 0, 2], cost: 450, price: 2450, min: 1500, max: 3900, shelf: 'FBA-ONT8', age: 27, holdsBb: false, rule: 'rule-fast-movers' },
    { sku: 'BP-PRAG-003', asin: '0135957052', cond: 'USED_LIKE_NEW', channel: 'FBA', status: 'ACTIVE', qty: [1, 0, 0], cost: 700, price: 3290, min: 2000, max: 4800, shelf: 'FBA-DFW7', age: 12, holdsBb: true, rule: 'rule-fast-movers' },
    { sku: 'BP-CLRS-004', asin: '026204630X', cond: 'USED_VERY_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [1, 1, 0], cost: 2200, price: 7850, min: 4800, max: 11500, shelf: 'FBA-MDW2', age: 42, holdsBb: true, rule: 'rule-fast-movers' },
    { sku: 'BP-OSC-005', asin: '1119456339', cond: 'USED_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [2, 0, 0], cost: 1400, price: 6490, min: 3900, max: 9900, shelf: 'FBA-BWI2', age: 64, holdsBb: true, rule: 'rule-fast-movers' },
    { sku: 'BP-EJAV-006', asin: '0134685997', cond: 'USED_VERY_GOOD', channel: 'FBM', status: 'ACTIVE', qty: [2, 0, 0], cost: 300, price: 2390, min: 1400, max: 3900, shelf: 'A-04-B2', age: 35, holdsBb: false, rule: 'rule-fast-movers', channels: ['Amazon', 'eBay', 'AbeBooks'] },
    { sku: 'BP-ANAT-007', asin: '1451192835', cond: 'USED_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [1, 0, 1], cost: 1100, price: 4150, min: 2800, max: 7400, shelf: 'FBA-CLT2', age: 95, holdsBb: false, rule: 'rule-fast-movers' },
    { sku: 'BP-HARR-008', asin: '1260454215', cond: 'USED_VERY_GOOD', channel: 'FBM', status: 'ACTIVE', qty: [1, 0, 0], cost: 4500, price: 14600, min: 9500, max: 21000, shelf: 'B-01-A1', age: 51, holdsBb: true, rule: 'rule-fast-movers', channels: ['Amazon', 'eBay', 'Walmart', 'Alibris'] },
    { sku: 'BP-VALU-009', asin: '1119425689', cond: 'USED_LIKE_NEW', channel: 'FBA', status: 'ACTIVE', qty: [1, 0, 0], cost: 1600, price: 5490, min: 3600, max: 8900, shelf: 'FBA-PHX6', age: 29, holdsBb: true, rule: 'rule-fast-movers' },
    { sku: 'BP-CTCI-010', asin: '0984782850', cond: 'USED_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [4, 1, 0], cost: 350, price: 2190, min: 1400, max: 3600, shelf: 'FBA-IND4', age: 21, holdsBb: true, rule: 'rule-fast-movers' },
    { sku: 'BP-CALC-011', asin: '1285741552', cond: 'USED_ACCEPTABLE', channel: 'FBA', status: 'ACTIVE', qty: [1, 0, 0], cost: 1200, price: 4850, min: 3200, max: 8900, shelf: 'FBA-TEB9', age: 194, holdsBb: false, rule: 'rule-fast-movers' },
    { sku: 'BP-STRG-012', asin: '0980232716', cond: 'USED_VERY_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [2, 0, 0], cost: 900, price: 5290, min: 3400, max: 7800, shelf: 'FBA-LAS1', age: 77, holdsBb: true, rule: 'rule-fast-movers' },
    { sku: 'BP-BLCK-013', asin: '0314266143', cond: 'USED_LIKE_NEW', channel: 'FBA', status: 'ACTIVE', qty: [1, 0, 0], cost: 1800, price: 6150, min: 4200, max: 8900, shelf: 'FBA-DFW7', age: 44, holdsBb: true, rule: 'rule-fast-movers' },
    { sku: 'BP-CIVP-014', asin: '1454886390', cond: 'USED_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [1, 0, 0], cost: 400, price: 3150, min: 1900, max: 5200, shelf: 'FBA-SMF3', age: 188, holdsBb: false, rule: 'rule-medium-velocity' },
    { sku: 'BP-BLUE-015', asin: '1647082757', cond: 'USED_VERY_GOOD', channel: 'FBA', status: 'INBOUND', qty: [0, 0, 3], cost: 500, price: 2650, min: 1600, max: 3900, shelf: 'FBA-INBOUND', age: 4, holdsBb: false, rule: 'rule-fast-movers' },
    { sku: 'BP-ROAD-016', asin: '0307277674', cond: 'USED_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [2, 0, 0], cost: 150, price: 895, min: 850, max: 1495, shelf: 'FBA-ONT8', age: 52, holdsBb: false, rule: 'rule-fast-movers' }, // Below Global Payout Limit!
    { sku: 'BP-HABI-017', asin: '081298160X', cond: 'USED_ACCEPTABLE', channel: 'FBA', status: 'ACTIVE', qty: [1, 0, 0], cost: 100, price: 799, min: 750, max: 1400, shelf: 'FBA-ONT8', age: 215, holdsBb: false, rule: 'rule-fast-movers' }, // Below Global Payout Limit + Aging >180!
    { sku: 'BP-MILL-018', asin: '0874775175', cond: 'USED_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [1, 0, 0], cost: 200, price: 1190, min: 990, max: 2495, shelf: 'FBA-CMH1', age: 268, holdsBb: false, rule: 'rule-long-tail', suppressed: true }, // Dead stock >260d!
    { sku: 'BP-ALBR-019', asin: '030005579X', cond: 'USED_VERY_GOOD', channel: 'FBM', status: 'ACTIVE', qty: [2, 0, 0], cost: 250, price: 1490, min: 1100, max: 2195, shelf: 'C-02-D4', age: 31, holdsBb: true, rule: 'rule-fast-movers', channels: ['Amazon', 'AbeBooks'] },
    { sku: 'BP-TUFT-020', asin: '0961392142', cond: 'USED_LIKE_NEW', channel: 'FBA', status: 'ACTIVE', qty: [1, 0, 0], cost: 600, price: 2990, min: 2100, max: 4200, shelf: 'FBA-IND4', age: 19, holdsBb: true, rule: 'rule-fast-movers', lock: true },
    { sku: 'BP-ZERO-021', asin: '1591846447', cond: 'NEW', channel: 'FBA', status: 'ACTIVE', qty: [3, 0, 0], cost: 900, price: 2150, min: 1600, max: 2800, shelf: 'FBA-IND4', age: 24, holdsBb: true, rule: 'rule-fast-movers' },
    { sku: 'BP-ASTR-022', asin: '1465475931', cond: 'NEW', channel: 'FBM', status: 'ACTIVE', qty: [1, 0, 0], cost: 850, price: 1990, min: 1950, max: 2900, shelf: 'D-03-A2', age: 412, holdsBb: false, rule: 'rule-fast-movers', channels: ['Amazon', 'eBay'] },
    { sku: 'BP-KNTH-023', asin: '0201896834', cond: 'USED_GOOD', channel: 'FBA', status: 'ACTIVE', qty: [1, 1, 0], cost: 1900, price: 8950, min: 4200, max: 8500, shelf: 'FBA-MDW2', age: 95, holdsBb: false, rule: 'rule-fast-movers', suppressed: true },
  ];

  return rows.map((r) => {
    const p = pick(r.asin);
    const fees = calculateBookFees({
      salePriceCents: r.price,
      buyCostCents: r.cost,
      weightOz: p.weightOz,
      dimensionsIn: p.dimensionsIn,
      channel: r.channel,
      settings: DEFAULT_SETTINGS,
    });
    const tags: InventoryItem['tags'] = [];
    if (r.holdsBb) tags.push('WINNING_BUY_BOX');
    if (fees.netPayoutCents < DEFAULT_SETTINGS.globalPayoutLimitCents) tags.push('BELOW_PAYOUT_LIMIT');
    if (r.max > 0 && r.price > r.max) tags.push('HIGH_PRICE_ALERT');
    if (r.suppressed) tags.push('SUPPRESSED_BUY_BOX');
    if (r.age >= 180) tags.push('AGING_180_PLUS');
    if (r.lock) tags.push('MANUAL_LOCK');

    return {
      sku: r.sku,
      asin: r.asin,
      isbn13: p.isbn13,
      title: p.title,
      condition: r.cond,
      conditionNote:
        r.cond === 'USED_LIKE_NEW'
          ? 'Crisp pages, clean cover, ships fast.'
          : r.cond === 'USED_VERY_GOOD'
            ? 'Light shelf wear, tight binding, clean text.'
            : 'Complete readable copy, minor wear.',
      channel: r.channel,
      marketplaces: r.channels ?? ['Amazon'],
      status: r.status,
      qtyAvailable: r.qty[0],
      qtyReserved: r.qty[1],
      qtyInbound: r.qty[2],
      buyCostCents: r.cost,
      currentPriceCents: r.price,
      minPriceCents: r.min,
      maxPriceCents: r.max,
      manualPriceLock: Boolean(r.lock),
      repricerRuleId: r.rule,
      shelfLocation: r.shelf,
      ageDays: r.age,
      asr6m: p.asr6m,
      soldDays6m: p.soldDays6m,
      weightOz: p.weightOz,
      holdsBuyBox: r.holdsBb,
      tags,
      lastRepricedAt: '2026-12-01T09:15:00.000Z',
      listedAt: new Date(Date.UTC(2026, 11, 1) - r.age * 86_400_000).toISOString(),
    };
  });
}

export const DEFAULT_REFUND_CLAIMS: RefundClaim[] = [
  {
    id: 'CLM-2041',
    sku: 'BP-CLRS-004',
    asin: '026204630X',
    title: 'Introduction to Algorithms, Fourth Edition (CLRS)',
    claimType: 'LOST_WAREHOUSE',
    status: 'ELIGIBLE',
    units: 1,
    estimatedRecoveryCents: 6840,
    contingencyFeePct: 20,
    detectedAt: '2026-11-28T14:20:00.000Z',
  },
  {
    id: 'CLM-2042',
    sku: 'BP-HARR-008',
    asin: '1260454215',
    title: "Harrison's Principles of Internal Medicine, 21st Edition",
    claimType: 'DAMAGED_INBOUND',
    status: 'SUBMITTED',
    units: 1,
    estimatedRecoveryCents: 11200,
    contingencyFeePct: 20,
    caseId: 'AMZ-CASE-98412031',
    detectedAt: '2026-11-24T10:05:00.000Z',
  },
  {
    id: 'CLM-2043',
    sku: 'BP-VALU-009',
    asin: '1119425689',
    title: 'Valuation: Measuring and Managing the Value of Companies, 7th Edition',
    claimType: 'CUSTOMER_RETURN_MISSING',
    status: 'UNDER_REVIEW',
    units: 1,
    estimatedRecoveryCents: 4410,
    contingencyFeePct: 20,
    caseId: 'AMZ-CASE-98299412',
    detectedAt: '2026-11-19T16:40:00.000Z',
  },
  {
    id: 'CLM-2044',
    sku: 'BP-DDIA-001',
    asin: '1491950358',
    title: 'Designing Data-Intensive Applications',
    claimType: 'FEE_OVERCHARGE',
    status: 'RECOVERED',
    units: 2,
    estimatedRecoveryCents: 1940,
    contingencyFeePct: 20,
    caseId: 'AMZ-CASE-97910045',
    detectedAt: '2026-11-05T09:12:00.000Z',
    resolvedAt: '2026-11-14T18:30:00.000Z',
  },
];

export const DEFAULT_REMOVAL_ORDERS: RemovalOrder[] = [
  {
    id: 'REM-801',
    createdAt: '2026-11-25T11:30:00.000Z',
    type: 'RETURN',
    status: 'PROCESSING',
    items: [
      {
        sku: 'BP-OLD-901',
        asin: '032157351X',
        title: 'Legacy Algorithms Print Edition',
        qty: 1,
        ageDays: 312,
      },
    ],
    estimatedFeeCents: 97,
  },
];

export const DEFAULT_ALERTS: PriceAlertRule[] = [
  {
    id: 'ALT-101',
    asin: '1491950358',
    title: 'Designing Data-Intensive Applications',
    metric: 'NEW',
    targetValue: 3500,
    notifyEmail: true,
    notifyTelegram: true,
    notifyWebhook: false,
    triggered: true,
    createdAt: '2026-11-20T09:00:00.000Z',
    triggeredAt: '2026-11-30T14:22:00.000Z',
  },
  {
    id: 'ALT-102',
    asin: '1285741552',
    title: 'Calculus: Early Transcendentals, 8th Edition',
    metric: 'USED',
    targetValue: 4000,
    notifyEmail: true,
    notifyTelegram: false,
    notifyWebhook: true,
    triggered: false,
    createdAt: '2026-11-22T12:15:00.000Z',
  },
];

export const DEFAULT_SHIPMENTS: FbaShipmentBatch[] = [
  {
    id: 'FBA-1892A',
    name: 'Nov Textbook & Tech Batch #14',
    status: 'WORKING',
    destinationFc: 'IND4 (Indianapolis, IN)',
    createdAt: '2026-12-01T07:30:00.000Z',
    items: [
      {
        sku: 'BP-BLUE-015',
        asin: '1647082757',
        isbn13: '9781647082758',
        title: 'The Bluebook: A Uniform System of Citation, 21st Edition',
        condition: 'USED_VERY_GOOD',
        qty: 3,
        listPriceCents: 2650,
      },
    ],
  },
];

export const DEFAULT_TASKS: DashboardTask[] = [
  {
    id: 'TSK-1',
    title: 'Review 3 SKUs priced below $4.00 Global Payout Limit',
    category: 'REPRICING',
    priority: 'HIGH',
    done: false,
    createdAt: '2026-12-01T08:10:00.000Z',
  },
  {
    id: 'TSK-2',
    title: 'Create FBA removal order for 4 aging (>180d) FBA books before LTSF',
    category: 'INVENTORY',
    priority: 'HIGH',
    done: false,
    createdAt: '2026-12-01T08:20:00.000Z',
  },
  {
    id: 'TSK-3',
    title: 'Submit Refund Hunter claim CLM-2041 ($68.40 lost CLRS copy)',
    category: 'REFUNDS',
    priority: 'MEDIUM',
    done: false,
    createdAt: '2026-11-30T19:00:00.000Z',
  },
  {
    id: 'TSK-4',
    title: 'Finish packing FBA batch FBA-1892A & print item labels',
    category: 'SOURCING',
    priority: 'LOW',
    done: true,
    createdAt: '2026-11-29T14:00:00.000Z',
  },
];

export const DEFAULT_SCAN_HISTORY: ScanHistoryItem[] = [
  {
    id: 'SCN-1',
    asin: '1491950358',
    isbn13: '9781491950357',
    title: 'Designing Data-Intensive Applications',
    buyCostCents: 500,
    targetPriceCents: 3180,
    netProfitCents: 1387,
    verdict: 'STRONG_BUY',
    mode: 'LIVE',
    scannedAt: '2026-12-01T09:42:00.000Z',
  },
  {
    id: 'SCN-2',
    asin: '1119425689',
    isbn13: '9781119425687',
    title: 'Valuation: Measuring and Managing the Value of Companies, 7th Edition',
    buyCostCents: 800,
    targetPriceCents: 5250,
    netProfitCents: 2746,
    verdict: 'STRONG_BUY',
    mode: 'OFFLINE_DB',
    scannedAt: '2026-12-01T09:18:00.000Z',
  },
  {
    id: 'SCN-3',
    asin: '0874775175',
    isbn13: '9780874775174',
    title: 'Outdated Niche Symposium Proceedings (1992 Print Monograph)',
    buyCostCents: 300,
    targetPriceCents: 749,
    netProfitCents: -346,
    verdict: 'REJECT',
    mode: 'OFFLINE_DB',
    scannedAt: '2026-12-01T08:51:00.000Z',
  },
];

export const DEFAULT_SOLD_TODAY: SoldTodayRecord[] = [
  {
    id: 'SLD-1',
    orderId: '114-9283741-8832104',
    sku: 'BP-DDIA-001',
    asin: '1491950358',
    title: 'Designing Data-Intensive Applications',
    condition: 'USED_VERY_GOOD',
    channel: 'FBA',
    soldPriceCents: 3490,
    buyCostCents: 800,
    netProfitCents: 1218,
    soldAt: '2026-12-01T09:30:00.000Z',
  },
  {
    id: 'SLD-2',
    orderId: '114-5102938-1120495',
    sku: 'BP-CLRS-004',
    asin: '026204630X',
    title: 'Introduction to Algorithms, Fourth Edition (CLRS)',
    condition: 'USED_VERY_GOOD',
    channel: 'FBA',
    soldPriceCents: 7850,
    buyCostCents: 2200,
    netProfitCents: 3412,
    soldAt: '2026-12-01T08:12:00.000Z',
  },
  {
    id: 'SLD-3',
    orderId: '112-4019283-7741290',
    sku: 'BP-ALBR-019',
    asin: '030005579X',
    title: 'Interaction of Color: 50th Anniversary Edition',
    condition: 'USED_VERY_GOOD',
    channel: 'FBM',
    soldPriceCents: 1490,
    buyCostCents: 250,
    netProfitCents: 553,
    soldAt: '2026-12-01T06:44:00.000Z',
  },
  {
    id: 'SLD-4',
    orderId: '113-7738291-5510923',
    sku: 'BP-CTCI-010',
    asin: '0984782850',
    title: 'Cracking the Coding Interview, 6th Edition',
    condition: 'USED_GOOD',
    channel: 'FBA',
    soldPriceCents: 2190,
    buyCostCents: 350,
    netProfitCents: 632,
    soldAt: '2026-12-01T05:19:00.000Z',
  },
];

export const DEFAULT_DAILY_SALES: DailySalesPoint[] = [
  { date: '2026-11-18', label: 'Nov 18', revenueCents: 11420, profitCents: 4290, units: 4 },
  { date: '2026-11-19', label: 'Nov 19', revenueCents: 18650, profitCents: 7140, units: 6 },
  { date: '2026-11-20', label: 'Nov 20', revenueCents: 9840, profitCents: 3560, units: 3 },
  { date: '2026-11-21', label: 'Nov 21', revenueCents: 22480, profitCents: 8920, units: 7 },
  { date: '2026-11-22', label: 'Nov 22', revenueCents: 16290, profitCents: 6180, units: 5 },
  { date: '2026-11-23', label: 'Nov 23', revenueCents: 13900, profitCents: 5120, units: 4 },
  { date: '2026-11-24', label: 'Nov 24', revenueCents: 19840, profitCents: 7740, units: 6 },
  { date: '2026-11-25', label: 'Nov 25', revenueCents: 8940, profitCents: 3120, units: 3 },
  { date: '2026-11-26', label: 'Nov 26', revenueCents: 15820, profitCents: 6040, units: 5 },
  { date: '2026-11-27', label: 'Nov 27', revenueCents: 24910, profitCents: 9650, units: 7 },
  { date: '2026-11-28', label: 'Nov 28', revenueCents: 17460, profitCents: 6810, units: 5 },
  { date: '2026-11-29', label: 'Nov 29', revenueCents: 14320, profitCents: 5390, units: 4 },
  { date: '2026-11-30', label: 'Nov 30', revenueCents: 19250, profitCents: 7490, units: 6 },
  { date: '2026-12-01', label: 'Today', revenueCents: 15020, profitCents: 5815, units: 4 },
];
