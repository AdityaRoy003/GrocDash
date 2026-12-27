import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, FileText, ShieldCheck, Clock, Bike } from 'lucide-react';
import { Button, Card } from '@grocdash/ui';
import { PublicNav } from '../components/landing/PublicNav';
import { APP_URLS } from '../lib/api';

export function DeliveryPartnerInfoPage() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-[#F4F6F1] text-[#151B18]">
      <PublicNav forceSolid />

      <section className="pt-28 pb-16 px-5 bg-[#09251A] text-white">
        <div className="max-w-6xl mx-auto mb-6">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
        </div>
        <div className="max-w-6xl mx-auto grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-8 space-y-5">
            <span className="inline-flex px-3 py-1 rounded-full bg-[#A8E64C] text-[#09251A] text-xs font-extrabold uppercase tracking-wider">
              GrocDash Delivery Partner Portal
            </span>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Deliver Essentials.
              <br />
              <span className="text-[#A8E64C]">On Your Schedule.</span>
            </h1>
            <p className="text-base text-white/75 max-w-2xl leading-relaxed">
              Partner with neighbourhood stores to fulfill daily grocery deliveries. Transparent onboarding, clear verification steps, and secure document handling.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/delivery-partner/apply">
                <Button variant="secondary" size="lg" className="!rounded-full !px-7">
                  Apply Now <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/delivery-partner/application-status">
                <Button variant="outline" size="lg" className="!rounded-full !px-7 !bg-transparent !text-white !border-white/25 hover:!bg-white/10">
                  Check Application Status
                </Button>
              </Link>
              <a
                href={APP_URLS.delivery}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="ghost" size="lg" className="!rounded-full !px-6 !text-[#A8E64C] hover:!bg-white/10 border border-[#A8E64C]/35">
                  Already a Rider? Sign In →
                </Button>
              </a>
            </div>
          </div>
          <div className="lg:col-span-4 rounded-3xl bg-white/5 border border-white/10 p-6 space-y-3 text-xs text-white/75">
            <ShieldCheck className="w-7 h-7 text-[#A8E64C]" />
            <div className="text-sm font-bold text-white">Honest Earnings Policy</div>
            <p className="leading-relaxed">
              GrocDash does not guarantee fixed daily or monthly income. Earnings, distance payouts, and incentives depend on order demand, completed deliveries, company policies, and applicable terms.
            </p>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-5 py-16 space-y-14">
        <section className="grid md:grid-cols-3 gap-6">
          {[
            { icon: Clock, title: 'Flexible Hours', text: 'Choose full-time, part-time, or preferred neighbourhood shifts based on availability.' },
            { icon: Bike, title: 'Vehicle Choice', text: 'Support for EV scooters, petrol scooters, motorcycles, and bicycles as configured per zone.' },
            { icon: FileText, title: 'Guided Verification', text: 'Upload documents securely and track your exact review status online at any time.' },
          ].map((b) => (
            <Card key={b.title} className="p-6 space-y-2.5">
              <b.icon className="w-6 h-6 text-[#123C2A]" />
              <h3 className="text-lg font-bold text-[#151B18]">{b.title}</h3>
              <p className="text-sm text-[#5d6860] leading-relaxed">{b.text}</p>
            </Card>
          ))}
        </section>

        <section className="grid lg:grid-cols-2 gap-8">
          <Card className="p-7 space-y-4">
            <h2 className="text-xl font-extrabold text-[#123C2A]">Eligibility Requirements</h2>
            <ul className="space-y-3 text-sm text-[#4f5952]">
              {[
                'Minimum 18 years of age with valid Indian identity proof.',
                'Smartphone with internet connectivity and GPS capability.',
                'Valid driving licence & vehicle RC/insurance (for motorized vehicles).',
                'Active bank account for payout settlements.',
              ].map((req) => (
                <li key={req} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#123C2A] mt-0.5 shrink-0" />
                  {req}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-7 space-y-4">
            <h2 className="text-xl font-extrabold text-[#123C2A]">Required Documents</h2>
            <div className="grid sm:grid-cols-2 gap-2.5 text-xs font-semibold text-[#18251C]">
              {[
                'Profile Photograph',
                'Identity Proof (Masked)',
                'Address Proof',
                'Driving Licence',
                'Vehicle Registration (RC)',
                'Insurance Document',
                'Bank Verification Proof',
              ].map((d) => (
                <div key={d} className="p-3 rounded-xl bg-[#F4F6F1] border border-[#123C2A]/8">
                  {d}
                </div>
              ))}
            </div>
            <p className="text-xs text-[#778078]">
              Uploaded documents are stored strictly outside public web folders and accessed only by authorized verification administrators. We never ask for UPI PINs, ATM PINs, or banking passwords.
            </p>
          </Card>
        </section>
      </div>
    </div>
  );
}
