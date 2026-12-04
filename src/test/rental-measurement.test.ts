import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {render,cleanup} from '@testing-library/react';
import {createElement} from 'react';
import {TrafficChoice} from '../components/leads/traffic-choice';
beforeEach(()=>{vi.resetModules();localStorage.clear();sessionStorage.clear();delete window.fbq;delete window._fbq;document.head.innerHTML='';document.body.innerHTML='';vi.stubGlobal('fetch',vi.fn());});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it.each(['/', '/start/', '/compare/', '/build/', '/churches/', '/churches/quiz/', '/rentals/', '/rentals/scottsdale/'])('leaves tracking off on %s even with old opt-ins',async pathname=>{
 vi.stubGlobal('location',{hostname:'axisledwalls.com',pathname,search:''});
 localStorage.setItem('axis-traffic-consent-v1','yes');localStorage.setItem('axis-ad-measurement','allowed');
 const traffic=await import('../lib/traffic');const meta=await import('../lib/meta-pixel');
 (await import('../../preview/rental-assets/measurement')).initRentalMeasurement();
 meta.startPixel();meta.trackSavedLead('test');await traffic.trackTraffic('page_view');await traffic.trackTraffic('quote_submitted');
 expect(fetch).not.toHaveBeenCalled();expect(window.fbq).toBeUndefined();expect(document.querySelector('script')).toBeNull();
});
it('renders no popup or preferences control for new visitors',()=>{
 const {container}=render(createElement(TrafficChoice,{}));expect(container).toBeEmptyDOMElement();
});
