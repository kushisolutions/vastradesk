import { AppLanguage } from './useLanguage';

/**
 * Full-application English -> Telugu UI translation dictionary.
 * Covers navigation, headers, POS counter billing, Orders & Racks,
 * Services & Pricing, Reports & Insights, Profile/Staff modals,
 * Customer Online Ordering, Digital Receipt, and Login/Tracking steps.
 */
const EN_TO_TE: Record<string, string> = {
  // Store Header & Navigation
  'Counter Billing': 'కౌంటర్ బిల్లింగ్',
  'Orders & Racks': 'ఆర్డర్లు & ర్యాక్‌లు',
  'Orders & Rack Tracking': 'ఆర్డర్లు & ర్యాక్ ట్రాకింగ్',
  'Services & Pricing': 'సేవలు & ధరల పట్టిక',
  'Reports & Insights': 'నివేదికలు & విశ్లేషణ',
  '⭐ Customer Feedback': '⭐ కస్టమర్ ఫీడ్‌బ్యాక్',
  'Feedback': 'ఫీడ్‌బ్యాక్',
  'powered by VastraDesk': 'VastraDesk ఆధారితం',
  'Store Owner': 'షాపు యజమాని',
  'Counter Staff': 'కౌంటర్ సిబ్బంది',
  'Manage Profile & Store': 'ప్రొఫైల్ & దుకాణం వివరాలు',
  'Manage Profile': 'ప్రొఫైల్ వివరాలు',
  'UPI ID & QR Settings': 'UPI ఐడీ & QR సెట్టింగ్‌లు',
  'Change Password': 'పాస్‌వర్డ్ మార్చండి',
  'Staff Management': 'సిబ్బంది నిర్వహణ',
  'Sign Out': 'సైన్ అవుట్',
  'Account': 'ఖాతా',

  // Common Buttons & States
  'Save Changes': 'మార్పులు సేవ్ చేయండి',
  'Saving...': 'సేవ్ అవుతోంది...',
  'Discard': 'రద్దు చేయండి',
  'Cancel': 'రద్దు చేయండి',
  'Add': 'చేర్చండి',
  'Clear': 'క్లియర్',
  'Clear All': 'అన్నీ క్లియర్ చేయండి',
  'Refresh': 'రిఫ్రెష్',
  'Attach': 'జత చేయండి',
  'Print': 'ప్రింట్',
  'Track Link': 'ట్రాక్ లింక్',
  'New Bill': 'కొత్త బిల్లు',
  'Go to Orders': 'ఆర్డర్లకు వెళ్ళండి',
  'Open Slip': 'రసీదు చూడండి',
  'Add to Cart': 'కార్ట్‌లో చేర్చు',
  'All': 'అన్నీ',
  'All Categories': 'అన్ని వర్గాలు',
  'Popular': 'ప్రముఖమైనవి',
  'Popular Only': 'ప్రముఖమైనవి మాత్రమే',
  'Recent': 'ఇటీవలి',
  'None': 'ఏదీ లేదు',
  'Loading...': 'లోడ్ అవుతోంది...',

  // POS / Counter Billing
  'Garments': 'దుస్తులు',
  'Services': 'సేవలు',
  'Selected:': 'ఎంచుకున్నది:',
  'Syncing rates...': 'ధరలు లోడ్ అవుతున్నాయి...',
  'Search 270+ garments in English or తెలుగు...': 'దుస్తులను తెలుగు లేదా ఇంగ్లీష్‌లో వెతకండి...',
  'Search enabled services...': 'అందుబాటులో ఉన్న సేవలను వెతకండి...',
  'Select a garment to see mapped service rates': 'ధరలు చూడటానికి ముందుగా వస్త్రాన్ని ఎంచుకోండి',
  'Enabled services for': 'ఎంచుకున్న సేవలు:',
  'No garment types found for this filter.': 'ఈ ఫిల్టర్‌కు దుస్తులు కనబడలేదు.',
  'Loading garment catalog...': 'దుస్తుల పట్టిక లోడ్ అవుతోంది...',
  'Loading enabled services...': 'సేవలు లోడ్ అవుతున్నాయి...',
  'No services are currently enabled for this store.': 'ఈ దుకాణంలో ప్రస్తుతం ఏ సేవలూ ఆన్ చేయబడలేదు.',
  'Customer Bill': 'కస్టమర్ బిల్లు',
  'Customer Mobile': 'కస్టమర్ మొబైల్',
  '10-digit mobile': '10-అంకెల మొబైల్ నంబర్',
  'Customer Name': 'కస్టమర్ పేరు',
  'Customer name': 'కస్టమర్ పేరు నమోదు చేయండి',
  'Added Items': 'చేర్చిన దుస్తులు',
  'Select a garment and a service to add items to the bill.': 'బిల్లులో చేర్చడానికి వస్త్రం మరియు సేవను ఎంచుకోండి.',
  '+ Add Note / Photo Proof': '+ నోట్ / ఫోటో జత చేయండి',
  'Stain mark, missing button, torn sleeve, starch...': 'మరకలు, బటన్ లేదు, చిరిగిన అంచు, గంజి...',
  'Upload / Camera Photo': 'ఫోటో తీయండి / అప్‌లోడ్ చేయండి',
  'Uploading...': 'అప్‌లోడ్ అవుతోంది...',
  'Or paste photo URL (optional)': 'లేదా ఫోటో లింక్ ఇవ్వండి (ఐచ్ఛికం)',
  'Delivery Date & Slots': 'డెలివరీ తేదీ & స్లాట్లు',
  'Today': 'ఈరోజు',
  'Tomorrow': 'రేపు',
  '+2 Days': '+2 రోజులు',
  '+3 Days': '+3 రోజులు',
  'Full': 'నిండింది',
  'Express Priority': 'ఎక్స్‌ప్రెస్ ప్రాధాన్యత',
  'Advance Paid': 'ముందస్తు చెల్లింపు',
  'CASH': 'నగదు',
  'UPI': 'యూపీఐ',
  'Items Subtotal': 'మొత్తం విలువ',
  'Subtotal': 'సబ్‌టోటల్',
  'Grand Total': 'మొత్తం బిల్లు',
  'Balance Due': 'బాకీ మొత్తం',
  'Create Order & Send WhatsApp': 'ఆర్డర్ నమోదు & వాట్సాప్ పంపండి',
  'Creating Order...': 'ఆర్డర్ తయారవుతోంది...',
  'Order Details Slip': 'ఆర్డర్ బిల్లు రసీదు',
  'Bill Receipt': 'బిల్లు రసీదు',
  'Customer': 'కస్టమర్',
  'Expected Delivery': 'డెలివరీ తేదీ',
  'Expected Date': 'డెలివరీ తేదీ',
  'Payment Mode': 'చెల్లింపు విధానం',
  'Unpaid (Pay on Pickup)': 'చెల్లించలేదు (పికప్ వద్ద చెల్లించండి)',

  // Orders & Racks
  'Search order #, phone, name, or rack...': 'ఆర్డర్ #, ఫోన్, పేరు లేదా ర్యాక్ వెతకండి...',
  'Refresh Orders': 'ఆర్డర్లు రిఫ్రెష్ చేయండి',
  'All Active': 'అన్నీ యాక్టివ్',
  'In Process': 'ప్రక్రియలో ఉంది',
  'Ready on Rack': 'ర్యాక్‌పై సిద్ధంగా ఉంది',
  'Ready': 'సిద్ధంగా ఉంది',
  'Delivered': 'డెలివరీ పూర్తయింది',
  'Cancelled': 'రద్దు చేయబడింది',
  'All Time': 'మొత్తం కాలం',
  'Weekly': 'వారం',
  'Monthly': 'నెల',
  'Yearly': 'సంవత్సరం',
  'Custom Range': 'కస్టమ్ తేదీలు',
  'From': 'నుండి',
  'To': 'వరకు',
  'No matching orders found': 'సరిపోయే ఆర్డర్లు కనబడలేదు',
  'Try changing the period, status filter, or search query.': 'తేదీలు, స్థితి లేదా శోధనను మార్చి చూడండి.',
  'Customer Slip & QR': 'కస్టమర్ రసీదు & QR',
  'Rack': 'ర్యాక్',
  'Ready to Pickup': 'పికప్‌కు సిద్ధం',
  'Mark Delivered': 'డెలివరీ అయింది',
  'Complete Pickup': 'పికప్ పూర్తి చేయండి',
  'Amount Collected Now (₹)': 'ఇప్పుడు వసూలు చేసిన మొత్తం (₹)',
  'Confirm & Deliver': 'నిర్ధారించి డెలివరీ చేయండి',
  'Load Next 50 Orders': 'తదుపరి 50 ఆర్డర్లు చూడండి',
  'Loading next 50 orders...': 'తదుపరి ఆర్డర్లు లోడ్ అవుతున్నాయి...',
  'All matching orders loaded': 'అన్ని ఆర్డర్లు చూపించబడ్డాయి',
  'Paid': 'చెల్లించినది',
  'Balance': 'బాకీ',
  'Due': 'డెలివరీ',

  // Services & Pricing
  'Store Services': 'దుకాణం సేవలు',
  'Garment & Service Price Map': 'దుస్తులు & సేవల ధరల పట్టిక',
  'Billing Rules': 'బిల్లింగ్ నియమాలు',
  'Customer Order Link': 'కస్టమర్ ఆర్డర్ లింక్',
  'Add Custom Garment': 'కొత్త వస్త్రం చేర్చండి',
  'Add Custom Garment & Rates': 'కొత్త వస్త్రం & ధరలు చేర్చండి',
  'Filter garment or service...': 'వస్త్రం లేదా సేవ వెతకండి...',
  'Turned On': 'ఆన్‌లో ఉన్నవి',
  'Turned Off': 'ఆఫ్‌లో ఉన్నవి',
  'Add Service': 'సేవ చేర్చండి',
  'New service name...': 'కొత్త సేవ పేరు...',
  'Active Only': 'యాక్టివ్ మాత్రమే',
  'All Rows': 'అన్నీ',
  'Reset ₹0': '₹0 కు రీసెట్',
  'Express Priority Fee (₹)': 'ఎక్స్‌ప్రెస్ ప్రాధాన్యత ఫీజు (₹)',
  'Delivery Slot Limits': 'డెలివరీ స్లాట్ పరిమితులు',
  '0 = Unlimited': '0 = పరిమితి లేదు',
  'Max Orders / Day': 'రోజుకు గరిష్ట ఆర్డర్లు',
  'Express Slots / Day': 'రోజుకు ఎక్స్‌ప్రెస్ స్లాట్లు',
  'Enable GST on Bills': 'బిల్లులపై GST ఆన్ చేయండి',
  'GST Slab': 'GST శాతం',
  'Pricing Type': 'ధర విధానం',
  'Incl.': 'కలిపి',
  'Excl.': 'విడిగా',
  'Saved with Save Changes': 'మార్పులు సేవ్ బటన్‌తో సేవ్ అవుతాయి',

  // Reports & Insights
  'Revenue, cash flow, turnaround & growth intelligence': 'ఆదాయం, నగదు ప్రవాహం & వ్యాపార విశ్లేషణ',
  'Export': 'ఎక్స్‌పోర్ట్',
  'Download CSV (.csv)': 'CSV డౌన్‌లోడ్ (.csv)',
  'Download Excel (.xls)': 'Excel డౌన్‌లోడ్ (.xls)',
  'Print / Save as PDF': 'ప్రింట్ / PDF సేవ్',
  'Gross Order Value': 'మొత్తం ఆర్డర్ల విలువ',
  'Collected Payments': 'వసూలైన చెల్లింపులు',
  'Pending Dues': 'వసూలు కావాల్సిన బాకీ',
  'Active Orders': 'ప్రస్తుత ఆర్డర్లు',
  'Owner Action Signals': 'యజమాని సూచనలు',
  'Key levers for cash collection, counter speed, and service mix': 'నగదు వసూలు మరియు సేవల పనితీరు వివరాలు',
  'Review queue': 'ఆర్డర్లు చూడండి',
  'Jump to Orders Queue:': 'ఆర్డర్ విభాగానికి వెళ్ళండి:',
  'Service Mix & Revenue Contribution': 'సేవల వారీ ఆదాయ వివరాలు',
  'Garment volume, revenue share, and average rate per item': 'దుస్తుల సంఖ్య, ఆదాయ వాటా మరియు సగటు ధర',
  'Operations, UPI & Retention': 'కార్యకలాపాలు, UPI & కస్టమర్లు',
  'Channel mix, rack readiness, and repeat customer share': 'చెల్లింపు విధానాలు & పునరావృత కస్టమర్లు',
  'Repeat Customers': 'పునరావృత కస్టమర్లు',
  'UPI vs. Cash Share': 'UPI vs నగదు వాటా',
  'Express Orders & Fees': 'ఎక్స్‌ప్రెస్ ఆర్డర్లు & ఫీజు',
  'Active Orders Awaiting Rack': 'ర్యాక్ కేటాయించని ఆర్డర్లు',
  'No billed garments in the selected date range yet.': 'ఎంచుకున్న తేదీలలో బిల్లు చేసిన దుస్తులు లేవు.',

  // Track & Stepper
  'Washing & pressing': 'వాషింగ్ & ఐరన్ జరుగుతోంది',
  'Awaiting pickup': 'పికప్ కోసం సిద్ధం',
  'Handed over': 'కస్టమర్‌కు అందజేయబడింది',
  'Order Cancelled': 'ఆర్డర్ రద్దు చేయబడింది',
  'Back to Store Dashboard': 'డ్యాష్‌బోర్డ్‌కు తిరిగి వెళ్ళండి',
  'Official Digital Receipt': 'అధికారిక డిజిటల్ రసీదు',
  'Customer Digital Receipt': 'కస్టమర్ డిజిటల్ రసీదు',
  'Print / Save PDF': 'ప్రింట్ / PDF సేవ్',
  'Collect': 'వసూలు చేయండి',
  'Deliver': 'డెలివరీ చేయండి',
  'service': 'సేవ',
  'services': 'సేవలు',
  'item': 'వస్తువు',
  'items': 'వస్తువులు',
  'pcs': 'పీసులు',
  'pc': 'పీస్',
  'Last Bill:': 'చివరి బిల్లు:',
  'garments': 'దుస్తులు',
  'Avg': 'సగటు',
  'order': 'ఆర్డర్',
  'orders': 'ఆర్డర్లు',
  'collected': 'వసూలైంది',
  'Cash': 'నగదు',
  'in process': 'ప్రక్రియలో',
  'ready on rack': 'ర్యాక్‌పై సిద్ధం',
  'orders collectable at pickup': 'పికప్ వద్ద వసూలు చేయవలసిన ఆర్డర్లు',
  'order collectable at pickup': 'పికప్ వద్ద వసూలు చేయవలసిన ఆర్డర్',
  'share': 'వాటా',
  '1. Category': '1. వర్గం',
  '2. Garment Name (English)': '2. వస్త్రం పేరు (ఇంగ్లీష్)',
  'Telugu Name (తెలుగు పేరు)': 'తెలుగు పేరు',
  'Garment Photograph': 'వస్త్రం ఫోటో',
  'Upload Photo': 'ఫోటో అప్‌లోడ్',
  '3. Services & Rates (₹)': '3. సేవలు & ధరలు (₹)',
  'Active on POS': 'బిల్లింగ్‌లో యాక్టివ్',
  'Mark Popular': 'ప్రముఖమైనదిగా గుర్తించండి',
  'Save Garment & Rates': 'వస్త్రం & ధరలు సేవ్ చేయండి',
  'Full Name': 'పూర్తి పేరు',
  'Mobile Number': 'మొబైల్ నంబర్',
  'Store Name': 'దుకాణం పేరు',
  'Express Fee (₹)': 'ఎక్స్‌ప్రెస్ ఫీజు (₹)',
  'Store Address': 'దుకాణం చిరునామా',
  'Store UPI ID (VPA)': 'దుకాణం UPI ఐడీ (VPA)',
  'Current Password': 'ప్రస్తుత పాస్‌వర్డ్',
  'New Password': 'కొత్త పాస్‌వర్డ్',
  'Confirm New Password': 'కొత్త పాస్‌వర్డ్ నిర్ధారించండి',
  'Add Counter Staff': 'కౌంటర్ సిబ్బందిని చేర్చండి',
  'Close': 'మూసివేయండి',
  'Save': 'సేవ్ చేయండి',
  'Update Password': 'పాస్‌వర్డ్ అప్‌డేట్ చేయండి',
  'Create Staff Login': 'సిబ్బంది లాగిన్ సృష్టించండి',
  'Express Delivery': 'ఎక్స్‌ప్రెస్ డెలివరీ',
  'Expected Date of Delivery:': 'డెలివరీ తేదీ:',
  'Garments for': 'కస్టమర్ దుస్తులు:',
  'Total Bill': 'మొత్తం బిల్లు',
  'Advance / Paid': 'ముందస్తు / చెల్లించినది',
  'Express Delivery Fee': 'ఎక్స్‌ప్రెస్ డెలివరీ ఫీజు',
  'View Photo': 'ఫోటో చూడండి',

  // Online Ordering
  'Online Laundry & Dry Cleaning Order': 'ఆన్‌లైన్ లాండ్రీ & డ్రై క్లీనింగ్ ఆర్డర్',
  'Available Services': 'అందుబాటులో ఉన్న సేవలు',
  'Your Laundry Cart': 'మీ లాండ్రీ కార్ట్',
  'Preferred Delivery Date': 'కోరుకున్న డెలివరీ తేదీ',
  'Estimated Total': 'అంచనా మొత్తం',
  'Your Full Name': 'మీ పూర్తి పేరు',
  '10-digit WhatsApp Mobile Number': '10-అంకెల వాట్సాప్ మొబైల్ నంబర్',
  'Pickup / stain notes (optional)': 'ప్రత్యేక సూచనలు (ఐచ్ఛికం)',
  'Place Laundry Order': 'లాండ్రీ ఆర్డర్ పంపండి',
  'Placing Order...': 'ఆర్డర్ నమోదవుతోంది...',

  // Login
  'Garment Billing, Rack Tracking & WhatsApp Receipts': 'దుస్తుల బిల్లింగ్, ర్యాక్ ట్రాకింగ్ & వాట్సాప్ రసీదులు',
  'Enter your registered mobile number or username to continue.': 'కొనసాగడానికి మీ మొబైల్ నంబర్ లేదా యూజర్‌నేమ్ నమోదు చేయండి.',
  'Mobile Number or Username': 'మొబైల్ నంబర్ లేదా యూజర్‌నేమ్',
  'Password': 'పాస్‌వర్డ్',
  'Sign In': 'సైన్ ఇన్',
  'Signing in...': 'సైన్ ఇన్ అవుతోంది...',
  'Forgot Username or Password?': 'యూజర్‌నేమ్ లేదా పాస్‌వర్డ్ మర్చిపోయారా?',
  'Back to Website': 'వెబ్‌సైట్‌కు వెళ్ళండి',
};

const CATALOG_EN_TO_TE: Record<string, string> = {
  // Categories
  "men's wear": 'పురుషుల దుస్తులు',
  "women's wear": 'మహిళల దుస్తులు',
  'kids wear': 'పిల్లల దుస్తులు',
  'household & linen': 'గృహ అవసరాలు & లినెన్',
  'premium & specialty care': 'ప్రీమియం & ప్రత్యేక సంరక్షణ',
  'footwear & bags': 'పాదరక్షలు & బ్యాగులు',
  'alterations & repairs': 'ఆల్టరేషన్లు & మరమ్మతులు',
  'convenience & add-ons': 'అదనపు సేవలు & సౌకర్యాలు',

  // Services
  'dry clean': 'డ్రై క్లీన్',
  'wash & iron': 'వాష్ & ఐరన్',
  'wash & fold': 'వాష్ & ఫోల్డ్',
  'steam iron': 'స్టీమ్ ఐరన్',
  'regular iron': 'సాధారణ ఐరన్',
  'rolling & polish': 'రోలింగ్ & పాలిష్',
  'starch & finish': 'గంజి & ఫినిష్',
  'stain removal': 'మరకల తొలగింపు',
  'bridal / wedding care': 'పెళ్లి & బ్రైడల్ సంరక్షణ',
  'leather & suede care': 'లెదర్ & స్యూడ్ సంరక్షణ',
  'shoe cleaning': 'షూ క్లీనింగ్',
  'bag cleaning': 'బ్యాగ్ క్లీనింగ్',
  'sanitization & odor removal': 'శానిటైజేషన్ & వాసన తొలగింపు',
  'stitching & alterations': 'కుట్టు & ఆల్టరేషన్',
  'express priority': 'ఎక్స్‌ప్రెస్ డెలివరీ',
  'hot water clean': 'వేడి నీటి శుభ్రత',
};

export function tr(enText: string, lang: AppLanguage): string {
  if (lang !== 'te') return enText;
  return EN_TO_TE[enText] || CATALOG_EN_TO_TE[enText.toLowerCase()] || enText;
}

export function trCatalog(
  enText?: string | null,
  teText?: string | null,
  lang: AppLanguage = 'en',
): string {
  const en = (enText || '').trim();
  const te = (teText || '').trim();
  if (lang === 'te') {
    if (te) return te;
    if (en) return CATALOG_EN_TO_TE[en.toLowerCase()] || EN_TO_TE[en] || en;
  }
  return en || te || '';
}

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from './apiClient';

let cachedCatalogTeMap: Record<string, string> | null = null;
let inflightCatalogFetch: Promise<Record<string, string>> | null = null;

async function loadCatalogTeMap(): Promise<Record<string, string>> {
  if (cachedCatalogTeMap) return cachedCatalogTeMap;
  if (inflightCatalogFetch) return inflightCatalogFetch;

  inflightCatalogFetch = Promise.all([
    apiFetch('/api/v1/store/catalog-meta').catch(() => null),
    apiFetch('/api/v1/store/services-catalog').catch(() => null),
  ])
    .then(([meta, svcs]) => {
      const next: Record<string, string> = { ...CATALOG_EN_TO_TE };
      for (const c of Array.isArray(meta?.categories) ? meta.categories : []) {
        if (c?.name && c?.nameTe) next[String(c.name).trim().toLowerCase()] = String(c.nameTe);
      }
      for (const g of Array.isArray(meta?.garmentTypes) ? meta.garmentTypes : []) {
        if (g?.name && g?.nameTe) next[String(g.name).trim().toLowerCase()] = String(g.nameTe);
      }
      const svcList = Array.isArray(svcs) ? svcs : svcs?.services || [];
      for (const s of svcList) {
        if (s?.name && s?.nameTe) next[String(s.name).trim().toLowerCase()] = String(s.nameTe);
      }
      cachedCatalogTeMap = next;
      return next;
    })
    .finally(() => {
      inflightCatalogFetch = null;
    });

  return inflightCatalogFetch;
}

export function useCatalogTranslator(lang: AppLanguage) {
  const [map, setMap] = useState<Record<string, string>>(
    () => cachedCatalogTeMap || CATALOG_EN_TO_TE,
  );

  useEffect(() => {
    if (lang !== 'te') return;
    let active = true;
    void loadCatalogTeMap().then((loaded) => {
      if (active) setMap(loaded);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  return useCallback(
    (enText?: string | null, teText?: string | null): string => {
      const en = (enText || '').trim();
      const te = (teText || '').trim();
      if (lang === 'te') {
        if (te) return te;
        if (en) {
          return map[en.toLowerCase()] || EN_TO_TE[en] || en;
        }
      }
      return en || te || '';
    },
    [lang, map],
  );
}
