import http from "k6/http";
import { check, sleep } from "k6";
export const options={stages:[{duration:"10s",target:8},{duration:"30s",target:8},{duration:"10s",target:0}],thresholds:{http_req_failed:["rate<0.01"],http_req_duration:["p(95)<300"]}};
export default function () {
  const base=__ENV.ARENA_BASE_URL||"http://localhost:3000";
  const r=http.get(base+"/api/v1/problems?size=12");
  check(r,{"catalog succeeds": (response)=>response.status===200});
  sleep(.2);
}
