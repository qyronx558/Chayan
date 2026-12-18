import { CONSENT_REQUIRED_REGIONS } from "./config"
import { CONSENT_KEY } from "./consent"

export function consentDefaultScript(): string {
  const regions = JSON.stringify(CONSENT_REQUIRED_REGIONS)
  const key = JSON.stringify(CONSENT_KEY)
  return `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',wait_for_update:500,region:${regions}});
var d=false;try{d=localStorage.getItem(${key})==='declined';}catch(e){}
var v=d?'denied':'granted';
gtag('consent','default',{ad_storage:'granted',ad_user_data:v,ad_personalization:v,analytics_storage:v});
if(d){(window.adsbygoogle=window.adsbygoogle||[]).requestNonPersonalizedAds=1;}`
}
