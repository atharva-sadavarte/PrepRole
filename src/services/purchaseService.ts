import Purchases, {
  PurchasesPackage,
  CustomerInfo,
  LOG_LEVEL,
} from 'react-native-purchases';
import {Platform, LogBox} from 'react-native';
import {REVENUECAT_PUBLIC_KEY} from '../config/purchases';

// Ignore RevenueCat setup warnings in dev so RedBox / LogBox modals don't pop up
// while Google Play Console products are in draft/pending review.
LogBox.ignoreLogs([
  '[RevenueCat]',
  'PurchasesError',
  "There's a problem with your configuration",
  'None of the products registered in the RevenueCat dashboard',
]);

let isConfigured = false;

/**
 * Initializes RevenueCat SDK with the authenticated user's ID
 * so purchases are permanently tied to their Supabase account.
 */
export async function initPurchases(userId?: string): Promise<void> {
  if (isConfigured) {
    if (userId) {
      await Purchases.logIn(userId);
    }
    return;
  }

  try {
    // Custom log handler: route error logs to console.warn instead of console.error
    // so React Native doesn't trigger the intrusive full-screen RedBox error modal.
    Purchases.setLogHandler((logLevel, message) => {
      if (logLevel === LOG_LEVEL.ERROR || logLevel === LOG_LEVEL.WARN) {
        console.warn(`[RevenueCat] ${message}`);
      } else if (logLevel === LOG_LEVEL.INFO) {
        console.info(`[RevenueCat] ${message}`);
      } else {
        console.debug(`[RevenueCat] ${message}`);
      }
    });

    Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.INFO);

    if (!REVENUECAT_PUBLIC_KEY) {
      console.log(
        'ℹ️ RevenueCat skipped (no API key configured for this platform in src/config/purchases.ts)',
      );
      return;
    }

    if (Platform.OS === 'android' || !REVENUECAT_PUBLIC_KEY.startsWith('goog_')) {
      Purchases.configure({
        apiKey: REVENUECAT_PUBLIC_KEY,
        appUserID: userId || null,
      });
      isConfigured = true;
      console.log('✅ RevenueCat initialized for user:', userId);
    } else {
      console.log('ℹ️ RevenueCat configured for Android Google Play (iOS StoreKit key can be added in purchases.ts)');
    }
  } catch (err) {
    console.warn('Failed to initialize RevenueCat:', err);
  }
}

/**
 * Detects device country/currency for fallback display when RevenueCat offerings
 * are temporarily unreachable (e.g. pending Google Play Console review).
 */
export function getLocalizedFallbackPrice(): {monthly: string; pack: string} {
  try {
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').toLowerCase();
    const locale = (new Intl.NumberFormat().resolvedOptions().locale || '').toLowerCase();

    const isIndia =
      tz.includes('calcutta') ||
      tz.includes('kolkata') ||
      tz.includes('asia/calcutta') ||
      tz.includes('asia/kolkata') ||
      locale.endsWith('-in') ||
      locale === 'en-in' ||
      locale.startsWith('hi');

    if (isIndia) {
      return {monthly: '₹499', pack: '₹199'};
    }

    const isUK =
      tz.includes('london') ||
      locale.endsWith('-gb') ||
      locale === 'en-gb';

    if (isUK) {
      return {monthly: '£4.49', pack: '£1.79'};
    }

    const isEurozone =
      tz.includes('berlin') ||
      tz.includes('paris') ||
      tz.includes('rome') ||
      tz.includes('madrid') ||
      tz.includes('amsterdam') ||
      tz.includes('vienna') ||
      tz.includes('brussels');

    if (isEurozone) {
      return {monthly: '€4.99', pack: '€1.99'};
    }
  } catch {
    // ignore
  }

  return {monthly: '$4.99', pack: '$1.99'};
}

/**
 * Finds the monthly Pro subscription package from available packages.
 */
export function findMonthlyPackage(packages: PurchasesPackage[]): PurchasesPackage | undefined {
  if (!packages || packages.length === 0) return undefined;

  return (
    packages.find(
      pkg =>
        pkg.packageType === 'MONTHLY' ||
        pkg.identifier === '$rc_monthly' ||
        pkg.identifier.toLowerCase().includes('monthly') ||
        pkg.identifier.toLowerCase().includes('pro') ||
        pkg.product?.identifier?.toLowerCase().includes('monthly') ||
        pkg.product?.identifier?.toLowerCase().includes('pro'),
    ) ||
    packages.find(pkg => pkg.packageType !== 'CUSTOM') ||
    packages[0]
  );
}

/**
 * Finds the 5-scan credit top-up pack from available packages.
 */
export function findScanPackPackage(packages: PurchasesPackage[]): PurchasesPackage | undefined {
  if (!packages || packages.length === 0) return undefined;

  return (
    packages.find(
      pkg =>
        pkg.packageType === 'CUSTOM' ||
        pkg.identifier === '$rc_custom' ||
        pkg.identifier.toLowerCase().includes('pack') ||
        pkg.identifier.toLowerCase().includes('scan') ||
        pkg.identifier.includes('5') ||
        pkg.product?.identifier?.toLowerCase().includes('pack') ||
        pkg.product?.identifier?.toLowerCase().includes('scan'),
    ) ||
    packages.find(pkg => pkg.packageType === 'CUSTOM')
  );
}

/**
 * Fetches available offerings from RevenueCat
 */
export async function getOfferings(): Promise<PurchasesPackage[]> {
  if (!isConfigured) {
    return [];
  }
  try {
    const offerings = await Purchases.getOfferings();
    if (offerings.current && offerings.current.availablePackages.length !== 0) {
      return offerings.current.availablePackages;
    }
    // Fallback: check all offerings if current is not explicitly flagged
    if (offerings.all) {
      for (const key of Object.keys(offerings.all)) {
        const off = offerings.all[key];
        if (off?.availablePackages && off.availablePackages.length > 0) {
          return off.availablePackages;
        }
      }
    }
    return [];
  } catch (err: any) {
    // When Google Play products are still in draft or not yet linked in Play Console,
    // getOfferings throws a ConfigurationError. We log it cleanly as info.
    console.log('ℹ️ RevenueCat offerings not active on Play Store yet:', err?.message || err);
    return [];
  }
}

/**
 * Purchases a package (triggers native Google Play bottom sheet)
 */
export async function purchasePackage(
  pkg: PurchasesPackage,
): Promise<{customerInfo: CustomerInfo; success: boolean}> {
  if (!isConfigured) {
    throw new Error('In-app purchases are not configured for this platform yet.');
  }
  try {
    const {customerInfo} = await Purchases.purchasePackage(pkg);
    return {customerInfo, success: true};
  } catch (err: any) {
    if (!err.userCancelled) {
      console.error('RevenueCat purchase error:', err);
      throw err;
    }
    return {customerInfo: {} as CustomerInfo, success: false};
  }
}

/**
 * Restores previous purchases
 */
export async function restorePurchases(): Promise<CustomerInfo | null> {
  if (!isConfigured) {
    return null;
  }
  try {
    const customerInfo = await Purchases.restorePurchases();
    return customerInfo;
  } catch (err) {
    console.error('Error restoring purchases:', err);
    return null;
  }
}

/**
 * Checks if the current user has an active Pro entitlement in RevenueCat
 */
export async function checkProEntitlement(): Promise<boolean> {
  try {
    if (!isConfigured) return false;
    const info = await Purchases.getCustomerInfo();
    return !!info?.entitlements?.active?.pro;
  } catch {
    return false;
  }
}

/**
 * Resets user session in RevenueCat upon app logout
 */
export async function logoutPurchases(): Promise<void> {
  try {
    if (isConfigured) {
      await Purchases.logOut();
      console.log('✅ RevenueCat user logged out');
    }
  } catch (err) {
    console.warn('Failed to logout RevenueCat session:', err);
  }
}
