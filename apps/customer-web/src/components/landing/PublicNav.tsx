import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { GrocDashLogo, Button } from '@grocdash/ui';

export function PublicNav({ forceSolid = false }: { forceSolid?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setMobileOpen(false), [location.pathname, location.hash]);

  const solid = forceSolid || scrolled;

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        solid
          ? 'bg-[#09251A]/95 backdrop-blur-xl border-b border-white/10 shadow-lg'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-5 h-[74px] flex items-center justify-between gap-6">
        <Link to="/" className="shrink-0">
          <GrocDashLogo variant="dark" size="md" subtitle="Hyperlocal" />
        </Link>

        <nav className="hidden lg:flex items-center gap-7 text-[13px] font-medium text-white/80">
          <a href="/#top" className="hover:text-white transition-colors">Home</a>
          <a href="/#how-it-works" className="hover:text-white transition-colors">How It Works</a>
          <a href="/#features" className="hover:text-white transition-colors">Features</a>
          <a href="/#about" className="hover:text-white transition-colors">About Us</a>
          <a href="/#contact" className="hover:text-white transition-colors">Contact</a>
          <Link
            to="/delivery-partner"
            className="text-[#A8E64C] font-semibold hover:text-white transition-colors"
          >
            Become a Partner
          </Link>
        </nav>

        <div className="hidden lg:flex items-center gap-3 shrink-0">
          <Link to="/auth">
            <Button variant="ghost" size="sm" className="!text-white hover:!bg-white/10">
              Login
            </Button>
          </Link>
          <Link to="/shop">
            <Button variant="secondary" size="sm">
              Start Shopping
            </Button>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          className="lg:hidden h-10 w-10 rounded-xl bg-white/10 text-white flex items-center justify-center"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-[#09251A] border-t border-white/10 px-5 py-5 space-y-3 text-sm text-white/85">
          <a href="/#top" className="block py-1.5 hover:text-white">Home</a>
          <a href="/#how-it-works" className="block py-1.5 hover:text-white">How It Works</a>
          <a href="/#features" className="block py-1.5 hover:text-white">Features</a>
          <a href="/#about" className="block py-1.5 hover:text-white">About Us</a>
          <a href="/#contact" className="block py-1.5 hover:text-white">Contact</a>
          <Link to="/delivery-partner" className="block py-1.5 text-[#A8E64C] font-bold">
            Become a Partner
          </Link>
          <div className="pt-3 border-t border-white/10 flex gap-3">
            <Link to="/auth" className="flex-1"><Button variant="outline" className="w-full !bg-transparent !text-white !border-white/25">Login</Button></Link>
            <Link to="/shop" className="flex-1"><Button variant="secondary" className="w-full">Shop Now</Button></Link>
          </div>
        </div>
      )}
    </header>
  );
}
