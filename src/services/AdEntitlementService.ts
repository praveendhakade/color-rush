/**
 * Purchase integration point for the Remove Ads product.
 * Replace the default provider with a Google Play Billing entitlement lookup
 * when that purchase is implemented. This value is intentionally not persisted.
 */
type Listener = (removeAdsOwned: boolean) => void;

class AdEntitlementService {
  private removeAdsOwned = false;
  private listeners = new Set<Listener>();

  canShowAds(): boolean {
    return !this.removeAdsOwned;
  }

  /** Called by the verified billing entitlement provider, never by UI state. */
  updateFromPurchaseProvider(removeAdsOwned: boolean): void {
    if (this.removeAdsOwned === removeAdsOwned) return;
    this.removeAdsOwned = removeAdsOwned;
    this.listeners.forEach((listener) => listener(removeAdsOwned));
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const adEntitlementService = new AdEntitlementService();

