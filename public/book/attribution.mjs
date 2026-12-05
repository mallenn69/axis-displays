export const attributionKeys=['utm_source','utm_medium','utm_campaign','utm_content','utm_term','ad','fbclid'];
const storageKey='axis-book-attribution-v1';
let captured={};
try{captured=JSON.parse(sessionStorage.getItem(storageKey)||'{}')}catch{}
const params=new URLSearchParams(location.search);
if(attributionKeys.some(key=>params.has(key))){
 captured={captured_at:Date.now()};
 for(const key of attributionKeys){const value=params.get(key);if(value)captured[key]=value.slice(0,500)}
 try{sessionStorage.setItem(storageKey,JSON.stringify(captured))}catch{}
}
export function attribution(){return {...captured}}
export function offerText(){return captured.ad==='holiday'?'Holiday special: free custom welcome screen with December bookings':captured.ad==='slides'?'Free slide design included with every booking':''}
