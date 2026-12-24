import React, { Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Sparkles,
  RefreshCw,
  ChefHat,
  Users,
  BellRing,
  MapPin,
  Store,
  ShieldCheck,
  Clock,
  Layers,
  CheckCircle2,
  Leaf,
  Wheat,
  Milk,
  Coffee,
  Droplets,
  SprayCan,
  Baby,
  UtensilsCrossed,
} from 'lucide-react';
import { Button, Input, Modal, StatusBanner, GrocDashLogo } from '@grocdash/ui';
import { api } from '../lib/api';
import { PublicNav } from '../components/landing/PublicNav';

const HeroScooterScene = React.lazy(() =>
  import('../components/landing/Landing3D').then((m) => ({ default: m.HeroScooterScene }))
);
const ScrollStory3DScene = React.lazy(() =>
  import('../components/landing/Landing3D').then((m) => ({ default: m.ScrollStory3DScene }))
);
const LandingDelivery3D = React.lazy(() =>
  import('../components/landing/Landing3D').then((m) => ({ default: m.LandingDelivery3D }))
);

const CATEGORIES = [
  { name: 'Fruits & Vegetables', slug: 'fruits-vegetables', icon: Leaf, note: 'Farm-fresh daily produce' },
  { name: 'Dairy & Bakery', slug: 'dairy-bread-eggs', icon: Milk, note: 'Chilled milk, curd & breads' },
  { name: 'Atta, Rice & Pulses', slug: 'atta-rice-dal', icon: Wheat, note: 'Everyday pantry staples' },
  { name: 'Snacks & Beverages', slug: 'snacks-munchies', icon: Coffee, note: 'Refreshments & savoury packs' },
  { name: 'Personal Care', slug: 'personal-care', icon: Droplets, note: 'Daily hygiene & skincare' },
  { name: 'Household Cleaning', slug: 'cleaning-laundry', icon: SprayCan, note: 'Home & kitchen care' },
  { name: 'Baby Care', slug: 'household-essentials', icon: Baby, note: 'Gentle everyday essentials' },
  { name: 'Kitchen Essentials', slug: 'oils-ghee-masala', icon: UtensilsCrossed, note: 'Oils, ghee & spices' },
];

const STORY_STEPS = [
  {
    step: '01',
    title: 'Discover',
    desc: 'Browse neighbourhood groceries, pantry essentials, and curated daily needs with intelligent search and real store availability.',
  },
  {
    step: '02',
    title: 'Choose',
    desc: 'Add products directly, build a basket with AI suggestions, or collaborate with flatmates inside a live Group Cart.',
  },
  {
    step: '03',
    title: 'Confirm',
    desc: 'Pick a saved address, review server-verified pricing and honest store-calculated ETAs, and complete secure checkout.',
  },
  {
    step: '04',
    title: 'Receive',
    desc: 'Watch every stage from picking and packing to doorstep OTP handover with real-time order updates.',
  },
];

const FAQS = [
  {
    q: 'What is GrocDash?',
    a: 'GrocDash is a hyperlocal grocery and daily essentials platform connecting neighbourhood customers, local stores, and delivery partners through one integrated digital experience.',
  },
  {
    q: 'How do I place an order?',
    a: 'Open the storefront, choose your delivery location or pincode, add available items to your basket, review the transparent bill summary, and confirm your order with secure online payment or Cash on Delivery where enabled.',
  },
  {
    q: 'Where is GrocDash available?',
    a: 'GrocDash launches city-by-city using configurable serviceable delivery zones. Enter your 6-digit pincode inside the store to verify active coverage in your neighbourhood.',
  },
  {
    q: 'How can I become a delivery partner?',
    a: 'Visit the Delivery Partner Portal (/delivery-partner), review eligibility requirements, and submit the multi-step online application along with required verification documents.',
  },
  {
    q: 'What documents are required?',
    a: 'Depending on your vehicle type and local policy, applicants typically provide a profile photo, identity proof, address proof, driving licence, vehicle RC, insurance document, and bank verification details.',
  },
  {
    q: 'How can a local store partner with GrocDash?',
    a: 'Use the "Become a Store Partner" enquiry form on this page. Our partnerships team reviews your store details and guides you through verification and catalogue onboarding.',
  },
  {
    q: 'How can I contact customer support?',
    a: 'Registered customers can raise tracked support tickets directly from their Profile page. For partnership or recruitment queries, email support@grocdash.in.',
  },
];

export function LandingPage() {
  const [heroScroll, setHeroScroll] = useState(0);
  const [storyStage, setStoryStage] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [partnerModal, setPartnerModal] = useState(false);
  const [enquiry, setEnquiry] = useState({
    storeName: '',
    ownerName: '',
    email: '',
    phone: '',
    city: 'Bengaluru',
    pincode: '',
    storeType: 'KIRANA',
    message: '',
  });
  const [enquiryMsg, setEnquiryMsg] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);

  const { data: stats } = useQuery({
    queryKey: ['public-stats'],
    queryFn: async () => (await api.get<any>('/delivery-partner/public-stats')).data,
  });

  useEffect(() => {
    const onScroll = () => {
      const p = Math.min(1, Math.max(0, window.scrollY / 700));
      setHeroScroll(p);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  async function submitStoreEnquiry(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingEnquiry(true);
    setEnquiryMsg(null);
    try {
      const res = await api.post<any>('/delivery-partner/store-enquiry', enquiry);
      setEnquiryMsg({ tone: 'green', text: res.message || 'Enquiry submitted successfully.' });
      setEnquiry({ storeName: '', ownerName: '', email: '', phone: '', city: 'Bengaluru', pincode: '', storeType: 'KIRANA', message: '' });
    } catch (err: any) {
      setEnquiryMsg({ tone: 'red', text: err.message || 'Please check your details and try again.' });
    } finally {
      setSubmittingEnquiry(false);
    }
  }

  return (
    <div id="top" className="bg-[#F4F6F1] text-[#151B18] overflow-x-hidden">
      <PublicNav />

      {/* ===================================================
          SECTION 2: CINEMATIC 3D HERO
      =================================================== */}
      <section className="relative min-h-screen bg-[#09251A] text-white flex items-center pt-24 pb-12 overflow-hidden">
        <div className="absolute inset-0">
          <Suspense fallback={<div className="w-full h-full bg-gradient-to-br from-[#09251A] to-[#061710]" />}>
            <HeroScooterScene scrollProgress={heroScroll} />
          </Suspense>
          {/* Editorial gradient scrim ensuring effortless contrast */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#09251A] via-[#09251A]/75 to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09251A] via-transparent to-[#09251A]/40 pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-5 w-full">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="max-w-2xl space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-white/15 bg-white/5 backdrop-blur-md text-[11px] font-semibold uppercase tracking-[0.18em] text-[#A8E64C]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#A8E64C]" />
              Groceries. Essentials. Delivered.
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[64px] font-extrabold tracking-[-0.03em] leading-[1.03]">
              Everyday Essentials.
              <br />
              <span className="text-[#A8E64C]">Delivered Smarter.</span>
            </h1>

            <p className="text-base sm:text-lg text-white/75 leading-relaxed max-w-xl font-normal">
              Your neighbourhood, your essentials, your convenience. Discover a smarter way to shop groceries and household needs through one integrated hyperlocal platform.
            </p>

            <div className="flex flex-wrap gap-3.5 pt-2">
              <Link to="/shop">
                <Button variant="secondary" size="lg" className="!rounded-full !px-7">
                  Start Shopping <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/delivery-partner">
                <Button
                  variant="outline"
                  size="lg"
                  className="!rounded-full !px-7 !bg-white/5 !text-white !border-white/25 hover:!bg-white/15 backdrop-blur-sm"
                >
                  Become a Delivery Partner
                </Button>
              </Link>
            </div>

            {/* Honest real-DB metrics strip — only shown when backend returns verified counts */}
            {stats && stats.activeStores > 0 && (
              <div className="pt-8 grid grid-cols-3 gap-6 max-w-md border-t border-white/10">
                <div>
                  <div className="text-2xl font-extrabold text-white">{stats.activeStores}</div>
                  <div className="text-[11px] uppercase tracking-wider text-white/50">Active Stores</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-white">{stats.categories}</div>
                  <div className="text-[11px] uppercase tracking-wider text-white/50">Categories</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-[#A8E64C]">{stats.verifiedRiders}</div>
                  <div className="text-[11px] uppercase tracking-wider text-white/50">Verified Riders</div>
                </div>
              </div>
            )}
          </motion.div>
        </div>

        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 hidden sm:flex flex-col items-center gap-1 text-[10px] uppercase tracking-[0.25em] text-white/40 pointer-events-none">
          Scroll to explore
          <ChevronDown className="w-4 h-4 animate-bounce" />
        </div>
      </section>

      {/* ===================================================
          SECTION 3: ABOUT GROCDASH
      =================================================== */}
      <section id="about" className="py-24 px-5 max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#123C2A]">About GrocDash</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#151B18] leading-tight">
              More Than Just Grocery Delivery.
            </h2>
          </div>
          <div className="lg:col-span-7 space-y-8">
            <p className="text-base sm:text-lg text-[#4b554e] leading-relaxed">
              GrocDash connects customers, neighbourhood stores, and delivery partners through one cohesive digital architecture — engineered for transparent inventory, honest delivery estimates, and intelligent everyday shopping.
            </p>
            <div className="grid sm:grid-cols-2 gap-6">
              {[
                { icon: Layers, title: 'Local Store Connectivity', text: 'Real store-specific stock and pricing instead of opaque central estimates.' },
                { icon: Sparkles, title: 'Intelligent Recommendations', text: 'AI shopping assistant and Smart Basket grounded strictly in live inventory.' },
                { icon: Clock, title: 'Honest Order Estimates', text: 'ETAs calculated from preparation time, distance, and rider availability.' },
                { icon: ShieldCheck, title: 'Real-Time Transparency', text: 'Verified payment integrity and live status updates at every fulfillment step.' },
              ].map((item) => (
                <div key={item.title} className="p-6 rounded-2xl bg-white border border-[#123C2A]/8">
                  <item.icon className="w-5 h-5 text-[#123C2A] mb-3" />
                  <h3 className="font-bold text-[#151B18] mb-1">{item.title}</h3>
                  <p className="text-sm text-[#636d66] leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================
          SECTION 4: HOW IT WORKS (3D SCROLL STORYTELLING)
      =================================================== */}
      <section id="how-it-works" className="bg-[#09251A] text-white py-24 px-5">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl mb-14 space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A8E64C]">How It Works</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              A seamless journey from discovery to doorstep.
            </h2>
          </div>

          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-3">
              {STORY_STEPS.map((s, idx) => {
                const active = storyStage === idx;
                return (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setStoryStage(idx)}
                    className={`w-full text-left p-6 rounded-2xl border transition-all duration-300 cursor-pointer ${
                      active
                        ? 'bg-white/10 border-[#A8E64C]/50 shadow-lg'
                        : 'bg-transparent border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-xs font-extrabold tracking-[0.2em] ${active ? 'text-[#A8E64C]' : 'text-white/40'}`}>
                        STEP {s.step}
                      </span>
                      {active && <span className="h-2 w-2 rounded-full bg-[#A8E64C]" />}
                    </div>
                    <h3 className="text-xl font-bold text-white">{s.title}</h3>
                    <p className="text-sm text-white/65 mt-1.5 leading-relaxed">{s.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 h-[380px] sm:h-[460px] rounded-3xl overflow-hidden border border-white/10 bg-[#0c2d1f] relative">
              <Suspense fallback={<div className="w-full h-full bg-[#0c2d1f]" />}>
                <ScrollStory3DScene stage={storyStage} />
              </Suspense>
              <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-white/55 pointer-events-none">
                <span>Stage {storyStage + 1} / 4</span>
                <span>{STORY_STEPS[storyStage].title}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================
          SECTION 5: EXPLORE CATEGORIES
      =================================================== */}
      <section className="py-24 px-5 max-w-7xl mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#123C2A]">Catalogue</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#151B18]">Explore Categories</h2>
          </div>
          <Link to="/catalog" className="text-sm font-bold text-[#123C2A] inline-flex items-center gap-1 hover:underline">
            Browse full store <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.name}
              to={`/catalog?category=${cat.slug}`}
              className="group p-6 rounded-2xl bg-white border border-[#123C2A]/8 hover:border-[#123C2A]/30 hover:shadow-[0_14px_34px_rgba(18,60,42,0.08)] transition-all flex flex-col"
            >
              <div className="h-11 w-11 rounded-xl bg-[#123C2A] text-[#A8E64C] flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                <cat.icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#151B18]">{cat.name}</h3>
              <p className="text-xs text-[#636d66] mt-1">{cat.note}</p>
              <span className="mt-5 text-xs font-bold text-[#123C2A] inline-flex items-center gap-1">
                Explore <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ===================================================
          SECTION 6: SMART FEATURES
      =================================================== */}
      <section id="features" className="py-24 px-5 bg-white border-y border-[#123C2A]/8">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl mb-12 space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#123C2A]">Platform Intelligence</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#151B18]">
              Engineered for smarter everyday shopping.
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { icon: Sparkles, title: 'AI Shopping Assistant', desc: 'Create budget-aware grocery lists using natural language — grounded strictly in real store inventory.', to: '/ai-shopping' },
              { icon: RefreshCw, title: 'Smart Basket', desc: 'Detects purchase intervals for staples like milk, bread, eggs, and rice to help prevent last-minute shortages.', to: '/smart-basket' },
              { icon: ChefHat, title: 'Recipe-to-Cart', desc: 'Convert recipe ingredients directly into matched, in-stock store products in a single click.', to: '/ai-shopping?tab=recipes' },
              { icon: Users, title: 'Group Cart', desc: 'Collaborate in real time with family or flatmates using an invite code, shared budget, and owner checkout.', to: '/group-cart' },
              { icon: BellRing, title: 'Price Drop Alerts', desc: 'Save products with a target price and get notified automatically when a store reduces the selling price.', to: '/shop' },
              { icon: MapPin, title: 'Live Tracking', desc: 'Follow order status transitions, delivery partner assignment, and OTP handover over authenticated Socket.IO.', to: '/orders' },
            ].map((f) => (
              <Link
                key={f.title}
                to={f.to}
                className="group p-7 rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/6 hover:bg-[#123C2A] hover:text-white transition-all duration-300"
              >
                <f.icon className="w-6 h-6 text-[#123C2A] group-hover:text-[#A8E64C] mb-5 transition-colors" />
                <h3 className="text-lg font-bold mb-2">{f.title}</h3>
                <p className="text-sm text-[#5d6860] group-hover:text-white/75 leading-relaxed">{f.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================
          SECTION 7: DELIVERY EXPERIENCE (3D ROUTE VISUALIZATION)
      =================================================== */}
      <section className="py-24 px-5 bg-[#09251A] text-white">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A8E64C]">Fulfillment</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              From Your Local Store to Your Door.
            </h2>
            <p className="text-sm sm:text-base text-white/70 leading-relaxed">
              Every order follows a structured, auditable lifecycle: confirmed payment, store picking checklist, dispatch packing, delivery partner pickup, and OTP-verified handover.
            </p>
            <div className="space-y-3 pt-2 text-sm">
              {[
                'Order placed with atomic stock reservation',
                'Local store picks and packs verified items',
                'Assigned delivery partner collects order',
                'OTP-verified delivery at customer doorstep',
              ].map((line) => (
                <div key={line} className="flex items-center gap-3 text-white/85">
                  <CheckCircle2 className="w-4 h-4 text-[#A8E64C] shrink-0" />
                  {line}
                </div>
              ))}
            </div>
            <p className="text-[11px] text-white/45 pt-2">
              Illustrative 3D route preview below. Active customer orders use live backend tracking and delivery partner coordinates.
            </p>
          </div>

          <div className="lg:col-span-7 h-[340px] sm:h-[400px] rounded-3xl overflow-hidden border border-white/10">
            <Suspense fallback={<div className="w-full h-full bg-[#0b261b]" />}>
              <LandingDelivery3D />
            </Suspense>
          </div>
        </div>
      </section>

      {/* ===================================================
          SECTION 8: WHY GROCDASH
      =================================================== */}
      <section className="py-24 px-5 max-w-7xl mx-auto">
        <div className="max-w-2xl mb-12 space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#123C2A]">Why GrocDash</p>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#151B18]">
            Built around clarity, not arbitrary promises.
          </h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            ['Convenient Shopping', 'Fast browsing across groceries, fresh produce, and household supplies on desktop or mobile.'],
            ['Local Store Partnerships', 'Connects neighbourhoods with real dark stores, supermarkets, and kirana partners.'],
            ['Smart Shopping Technology', 'AI-assisted discovery, Smart Basket replenishment, and recipe ingredient matching.'],
            ['Transparent Order Tracking', 'Honest delivery windows calculated from real preparation time, distance, and capacity.'],
            ['Customer-Focused Experience', 'Clear bill breakdowns, coupon validation, invoices, and accessible support tickets.'],
            ['Flexible Delivery Options', 'Immediate dispatch windows or scheduled delivery slots based on your day.'],
          ].map(([title, desc]) => (
            <div key={title} className="border-t-2 border-[#123C2A]/15 pt-5">
              <h3 className="font-bold text-[#151B18] mb-2">{title}</h3>
              <p className="text-sm text-[#5f6962] leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ===================================================
          SECTION 9: BECOME A DELIVERY PARTNER (PROMINENT)
      =================================================== */}
      <section className="py-20 px-5 max-w-7xl mx-auto">
        <div className="rounded-[32px] bg-gradient-to-br from-[#123C2A] via-[#0e3223] to-[#09251A] text-white p-8 sm:p-12 lg:p-16 grid lg:grid-cols-12 gap-10 items-center border border-white/10 shadow-2xl">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#A8E64C] text-[#09251A] text-xs font-extrabold uppercase tracking-wider">
              Delivery Partner Recruitment
            </span>
            <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
              Ride With GrocDash.
              <br />
              <span className="text-[#A8E64C]">Deliver More Possibilities.</span>
            </h2>
            <p className="text-sm sm:text-base text-white/75 leading-relaxed max-w-xl">
              Looking for a flexible earning opportunity? Join GrocDash as a delivery partner and help bring everyday essentials to customers in your neighbourhood. Apply online in minutes — our verification team reviews every application carefully.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/delivery-partner/apply">
                <Button variant="secondary" size="lg" className="!rounded-full !px-7">
                  Join as a Delivery Partner <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/delivery-partner">
                <Button variant="outline" size="lg" className="!rounded-full !px-7 !bg-transparent !text-white !border-white/25 hover:!bg-white/10">
                  Learn More
                </Button>
              </Link>
            </div>
            <p className="text-[11px] text-white/50">
              Earnings, incentives, and slot availability depend on operational demand, company policies, and applicable terms. No fixed income is guaranteed.
            </p>
          </div>
          <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-xs">
            {[
              ['01', 'Apply Online', 'Complete personal, vehicle & availability details.'],
              ['02', 'Upload Docs', 'Submit verification documents privately and securely.'],
              ['03', 'Team Review', 'Admin verifies documents and eligibility.'],
              ['04', 'Onboard & Ride', 'Activate your verified delivery partner account.'],
            ].map(([n, t, d]) => (
              <div key={n} className="p-4 rounded-2xl bg-white/5 border border-white/10">
                <div className="text-[#A8E64C] font-extrabold text-xs">{n}</div>
                <div className="font-bold text-white mt-1">{t}</div>
                <div className="text-white/60 mt-1 leading-relaxed">{d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================
          SECTION 10: STORE PARTNERSHIP
      =================================================== */}
      <section className="py-16 px-5 max-w-7xl mx-auto">
        <div className="rounded-3xl bg-white border border-[#123C2A]/10 p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#123C2A]">
              <Store className="w-4 h-4" /> Store Partnerships
            </div>
            <h2 className="text-3xl font-extrabold tracking-tight text-[#151B18]">
              Grow Your Local Business With GrocDash.
            </h2>
            <p className="text-sm sm:text-base text-[#5e6861] leading-relaxed">
              Local supermarkets, specialty grocers, and neighbourhood kirana stores can manage store-specific inventory, pricing, batches, and order fulfillment through the GrocDash Store Dashboard.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Button size="lg" className="!rounded-full !px-7" onClick={() => setPartnerModal(true)}>
              Become a Store Partner <ArrowRight className="w-4 h-4" />
            </Button>
            <a href={import.meta.env.VITE_STORE_DASHBOARD_URL || 'http://localhost:5174'} target="_blank" rel="noreferrer">
              <Button size="lg" variant="outline" className="!rounded-full !px-6">
                Store Partner Login →
              </Button>
            </a>
          </div>
        </div>
      </section>

      {/* ===================================================
          SECTION 11: FAQ
      =================================================== */}
      <section className="py-24 px-5 max-w-4xl mx-auto">
        <div className="text-center mb-12 space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#123C2A]">FAQ</p>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#151B18]">Frequently Asked Questions</h2>
        </div>
        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="bg-white rounded-2xl border border-[#123C2A]/10 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 font-bold text-sm sm:text-base text-[#151B18] cursor-pointer"
                >
                  {item.q}
                  <ChevronDown className={`w-4 h-4 text-[#123C2A] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm text-[#5d6860] leading-relaxed border-t border-[#123C2A]/6 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ===================================================
          SECTION 12: FOOTER
      =================================================== */}
      <footer id="contact" className="bg-[#09251A] text-white/75 pt-16 pb-10 px-5">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-white/10 text-sm">
          <div className="space-y-3">
            <GrocDashLogo variant="dark" size="md" subtitle="Groceries. Essentials. Delivered." />
            <p className="text-xs text-white/60 leading-relaxed max-w-xs">
              A modern hyperlocal platform connecting customers, local stores, and delivery partners across India.
            </p>
            <p className="text-xs text-white/50">Contact: support@grocdash.in</p>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="font-bold uppercase tracking-wider text-white mb-3">Platform</div>
            <Link to="/shop" className="block hover:text-[#A8E64C]">Customer Storefront</Link>
            <Link to="/ai-shopping" className="block hover:text-[#A8E64C]">AI Shopping Studio</Link>
            <Link to="/smart-basket" className="block hover:text-[#A8E64C]">Smart Basket</Link>
            <Link to="/group-cart" className="block hover:text-[#A8E64C]">Group Cart</Link>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="font-bold uppercase tracking-wider text-white mb-3">Partners</div>
            <Link to="/delivery-partner" className="block hover:text-[#A8E64C]">Become a Delivery Partner</Link>
            <Link to="/delivery-partner/apply" className="block hover:text-[#A8E64C]">Apply as Rider</Link>
            <Link to="/delivery-partner/application-status" className="block hover:text-[#A8E64C]">Track Application Status</Link>
            <button type="button" onClick={() => setPartnerModal(true)} className="block hover:text-[#A8E64C] cursor-pointer">
              Store Partnerships
            </button>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="font-bold uppercase tracking-wider text-white mb-3">Policies & Support</div>
            <Link to="/profile?tab=support" className="block hover:text-[#A8E64C]">Customer Support</Link>
            <span className="block text-white/50">Privacy Policy</span>
            <span className="block text-white/50">Terms & Conditions</span>
            <span className="block text-white/50">Refund Policy</span>
          </div>
        </div>
        <div className="max-w-7xl mx-auto pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-white/45">
          <span>© {new Date().getFullYear()} GrocDash. All rights reserved.</span>
          <span>Initial launch configurable by city & serviceable pincode.</span>
        </div>
      </footer>

      {/* Store Partnership Enquiry Modal */}
      <Modal
        open={partnerModal}
        onClose={() => {
          setPartnerModal(false);
          setEnquiryMsg(null);
        }}
        title="Become a Store Partner"
        description="Submit your local store details. Stored directly in MongoDB for our partnerships team."
      >
        <form onSubmit={submitStoreEnquiry} className="space-y-3">
          {enquiryMsg && <StatusBanner tone={enquiryMsg.tone}>{enquiryMsg.text}</StatusBanner>}
          <Input label="Store Name" required value={enquiry.storeName} onChange={(e) => setEnquiry({ ...enquiry, storeName: e.target.value })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Owner Name" required value={enquiry.ownerName} onChange={(e) => setEnquiry({ ...enquiry, ownerName: e.target.value })} />
            <Input label="Phone (+91...)" required value={enquiry.phone} onChange={(e) => setEnquiry({ ...enquiry, phone: e.target.value })} />
          </div>
          <Input label="Business Email" type="email" required value={enquiry.email} onChange={(e) => setEnquiry({ ...enquiry, email: e.target.value })} />
          <div className="grid sm:grid-cols-3 gap-3">
            <Input label="City" required value={enquiry.city} onChange={(e) => setEnquiry({ ...enquiry, city: e.target.value })} />
            <Input label="Pincode" required maxLength={6} value={enquiry.pincode} onChange={(e) => setEnquiry({ ...enquiry, pincode: e.target.value.replace(/\D/g, '') })} />
            <div>
              <label className="block text-xs font-semibold text-[#18251C] mb-1.5">Store Type</label>
              <select
                value={enquiry.storeType}
                onChange={(e) => setEnquiry({ ...enquiry, storeType: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#123C2A]/15 text-sm bg-white"
              >
                <option value="KIRANA">Kirana Shop</option>
                <option value="SUPERMARKET">Supermarket</option>
                <option value="ORGANIC">Organic Store</option>
                <option value="DARK_STORE">Dark Store</option>
              </select>
            </div>
          </div>
          <textarea
            rows={3}
            placeholder="Tell us about your store size or product assortment (optional)"
            value={enquiry.message}
            onChange={(e) => setEnquiry({ ...enquiry, message: e.target.value })}
            className="w-full p-3 rounded-xl border border-[#123C2A]/15 text-sm"
          />
          <Button type="submit" size="lg" className="w-full" loading={submittingEnquiry}>
            Submit Partnership Enquiry
          </Button>
        </form>
      </Modal>
    </div>
  );
}
