import { trafficAllowed, trafficChoice, setTrafficChoice, trackTraffic } from '../../src/lib/traffic';
import { measurementAllowed, setMeasurementAllowed, startPixel } from '../../src/lib/meta-pixel';
export function initRentalMeasurement() {
const panel = document.querySelector<HTMLElement>('#r-preferences-panel')!;
const analytics = document.querySelector<HTMLInputElement>('#r-analytics')!;
const ads = document.querySelector<HTMLInputElement>('#r-ads')!;
let viewed = false;
function explicitAdChoice() { try { return localStorage.getItem('axis-ad-measurement') === 'allowed'; } catch { return false; } }
function start() {
 if (!viewed && trafficAllowed()) { viewed = true; void trackTraffic('page_view'); }
 if (explicitAdChoice() && measurementAllowed()) startPixel();
}
function open() { analytics.checked = trafficAllowed(); ads.checked = explicitAdChoice() && measurementAllowed(); panel.hidden = false; }
function save(allowAnalytics: boolean, allowAds: boolean) { setTrafficChoice(allowAnalytics); setMeasurementAllowed(allowAds); panel.hidden = true; start(); }
document.querySelector('#r-preferences-open')?.addEventListener('click', open);
document.querySelector('#r-preferences-save')?.addEventListener('click', () => save(analytics.checked, ads.checked));
document.querySelector('#r-preferences-decline')?.addEventListener('click', () => save(false, false));
if (!trafficChoice()) open();
start();

}
