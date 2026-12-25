import React, { Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Provider, useDispatch } from 'react-redux';
import { ErrorBoundary, SplashLoader } from '@grocdash/ui';
import { store, setUser, setCart, setLocation, clearUser } from './store';
import { api, disconnectSocket, setUnauthorizedHandler } from './lib/api';
import { getGuestItems, toCartSummaryDTO } from './lib/guestCart';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { HomePage } from './pages/HomePage';

const DeliveryPartnerInfoPage = React.lazy(() => import('./pages/DeliveryPartnerInfoPage').then((m) => ({ default: m.DeliveryPartnerInfoPage })));
const DeliveryPartnerApplyPage = React.lazy(() => import('./pages/DeliveryPartnerApplyPage').then((m) => ({ default: m.DeliveryPartnerApplyPage })));
const ApplicationStatusPage = React.lazy(() => import('./pages/ApplicationStatusPage').then((m) => ({ default: m.ApplicationStatusPage })));
const CatalogPage = React.lazy(() => import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const ProductDetailPage = React.lazy(() => import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })));
const CartPage = React.lazy(() => import('./pages/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = React.lazy(() => import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const OrdersPage = React.lazy(() => import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const OrderTrackingPage = React.lazy(() => import('./pages/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage })));
const AIShoppingPage = React.lazy(() => import('./pages/AIShoppingPage').then((m) => ({ default: m.AIShoppingPage })));
const SmartBasketPage = React.lazy(() => import('./pages/SmartBasketPage').then((m) => ({ default: m.SmartBasketPage })));
const GroupCartPage = React.lazy(() => import('./pages/GroupCartPage').then((m) => ({ default: m.GroupCartPage })));
const ProfilePage = React.lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AuthPage = React.lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const ResetPasswordPage = React.lazy(() => import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

function Bootstrap({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch();
  const [, setHydrated] = useState(false);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      api.clearTokens();
      disconnectSocket();
      dispatch(clearUser());
      dispatch(setCart(null));
    });

    if (api.getToken()) {
      api
        .get<any>('/auth/me')
        .then((res) => {
          dispatch(setUser(res.data));
          return api.get<any>('/cart');
        })
        .then((cartRes) => dispatch(setCart(cartRes.data)))
        .catch(() => {
          api.clearTokens();
          dispatch(setUser(null));
        })
        .finally(() => setHydrated(true));
    } else {
      dispatch(setUser(null));
      const guestItems = getGuestItems();
      if (guestItems.length) dispatch(setCart(toCartSummaryDTO(guestItems)));
      setHydrated(true);
    }

    let hasSavedLocation = false;
    try {
      hasSavedLocation = Boolean(localStorage.getItem('grocdash_location'));
    } catch {
      hasSavedLocation = false;
    }

    if (!hasSavedLocation) {
      api
        .get<any>('/location/check?pincode=560038&lat=12.9762&lng=77.6485')
        .then((res) => {
          if (res.data?.serviceable) {
            dispatch(
              setLocation({
                label: res.data.zoneName || 'Indiranagar, Bengaluru',
                pincode: '560038',
                lat: 12.9762,
                lng: 77.6485,
                storeId: res.data.storeId,
                eta: res.data,
              })
            );
          }
        })
        .catch(() => {});
    }
  }, [dispatch]);

  return <>{children}</>;
}

const ShopLayout = ({ children }: { children: React.ReactNode }) => <Layout>{children}</Layout>;

export function App() {
  return (
    <ErrorBoundary fallbackTitle="GrocDash ran into a display error">
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <Bootstrap>
              <Suspense fallback={<SplashLoader subtitle="Groceries. Essentials. Delivered." />}>
                <Routes>
                  {/* Public cinematic landing page & delivery partner recruitment portal */}
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/delivery-partner" element={<DeliveryPartnerInfoPage />} />
                  <Route path="/delivery-partner/apply" element={<DeliveryPartnerApplyPage />} />
                  <Route path="/delivery-partner/application-status" element={<ApplicationStatusPage />} />

                  {/* Existing full customer storefront & shopping routes */}
                  <Route path="/shop" element={<ShopLayout><HomePage /></ShopLayout>} />
                  <Route path="/catalog" element={<ShopLayout><CatalogPage /></ShopLayout>} />
                  <Route path="/products/:slug" element={<ShopLayout><ProductDetailPage /></ShopLayout>} />
                  <Route path="/cart" element={<ShopLayout><CartPage /></ShopLayout>} />
                  <Route path="/checkout" element={<ShopLayout><CheckoutPage /></ShopLayout>} />
                  <Route path="/orders" element={<ShopLayout><OrdersPage /></ShopLayout>} />
                  <Route path="/orders/:id" element={<ShopLayout><OrderTrackingPage /></ShopLayout>} />
                  <Route path="/ai-shopping" element={<ShopLayout><AIShoppingPage /></ShopLayout>} />
                  <Route path="/smart-basket" element={<ShopLayout><SmartBasketPage /></ShopLayout>} />
                  <Route path="/group-cart" element={<ShopLayout><GroupCartPage /></ShopLayout>} />
                  <Route path="/profile" element={<ShopLayout><ProfilePage /></ShopLayout>} />
                  <Route path="/auth" element={<ShopLayout><AuthPage /></ShopLayout>} />
                  <Route path="/reset-password" element={<ShopLayout><ResetPasswordPage /></ShopLayout>} />
                </Routes>
              </Suspense>
            </Bootstrap>
          </BrowserRouter>
        </QueryClientProvider>
      </Provider>
    </ErrorBoundary>
  );
}
export default App;
