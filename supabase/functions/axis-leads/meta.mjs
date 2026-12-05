// Server-only. Never import this module into the public website.
const endpoint='https://graph.facebook.com/v27.0/1135493235533163/events';
export function buildScheduleEvent(data,req,id,time=Math.floor(Date.now()/1000)){
 if(data.get('meta_measurement')!=='allowed'||data.get('form_page')!=='book'||data.get('inquiry_type')!=='rental'||req.headers.get('sec-gpc')==='1')return null;
 if(!['https://axisledwalls.com','https://www.axisledwalls.com'].includes(req.headers.get('origin')))return null;
 const user_data={};
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
 if(ip&&ip.length<=45&&/^[\da-f:.]+$/i.test(ip))user_data.client_ip_address=ip;
 const ua=req.headers.get('user-agent');
 if(ua)user_data.client_user_agent=ua.slice(0,1024);
 for(const key of ['fbp','fbc']){
  const value=data.get('meta_'+key);
  if(typeof value==='string'&&value.length<=512&&/^fb\.\d+\.\d+\.[A-Za-z0-9_-]+$/.test(value))user_data[key]=value;
 }
 if(!user_data.fbp&&!user_data.fbc&&!(user_data.client_ip_address&&user_data.client_user_agent))return null;
 // Fixed URL excludes query strings, contact fields, event details and notes.
 return {event_name:'Schedule',event_id:id+'Schedule',event_time:time,action_source:'website',event_source_url:'https://axisledwalls.com/book/',user_data,custom_data:{content_name:'Axis rental date request'}};
}
export async function sendMetaEvent(event,token,testCode,request=fetch){
 if(!event)return {status:'skipped'};
 if(!token)return {status:'not_configured'};
 const body=JSON.stringify({data:[event],...(testCode?{test_event_code:testCode}:{})});
 for(let attempt=0;attempt<3;attempt++){
  try{
   const response=await request(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body});
   const result=await response.json();
   if(response.ok&&result.events_received===1)return {status:'accepted',events_received:1};
   // Never expose Meta error text, which may contain request or credential data.
   if(response.status<500&&response.status!==429&&!result.error?.is_transient)return {status:'rejected',http_status:response.status,error_code:Number(result.error?.code)||0};
  }catch{/* Retry transient failures with the same event ID for deduplication. */}
  if(attempt<2)await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));
 }
 return {status:'failed'};
}
