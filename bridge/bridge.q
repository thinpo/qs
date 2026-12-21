/ qs bridge: HTTP endpoint that lets the qs IDE run q inside a live pv process.
/ Start it with:  PV_BRIDGE_PORT=7700 pv -q bridge/bridge.q
/ Endpoints (JSON):
/   GET  /health -> {ok, service, version, port}
/   GET  /vars   -> {ok, vars:[{name,type,text}]}
/   POST /eval   {"src":"..."} -> {ok, json, text, error}
/   POST /value  {"src":"..."} -> {ok, json, text, error}
/ pv only keeps assignments made at top level, so /eval stages the source in a
/ file and loads it; /value evaluates one expression and returns its value.
/ pv drops a literal "*" header value, so every reply echoes the caller's
/ Origin instead, which also keeps the bridge usable from the browser IDE.

port:"J"$getenv[`PV_BRIDGE_PORT;"7700"];
actual:httpListen port;

textOf:{[x] @[.Q.s; x; {""}]};

/ value parses one line, so collapse the source's newlines before evaluating.
flatten:{[s] " " sv "\n" vs s};

/ Error text: a thrown value may be a char vector or a symbol, and .j.j would
/ turn a char vector into an array of single characters.
errText:{[e] $[10h = abs type e; e; string e]};

/ Build reply headers for the origin that made the request. pv keeps header
/ names in their wire case, so find Origin without assuming its casing.
originOf:{[req]
  h:req[`headers];
  ks:key h;
  hit:ks where {[k] "origin" ~ lower string k} each ks;
  if[0=count hit; :"http://127.0.0.1:4173"];
  v:h[first hit];
  if[0=count v; :"http://127.0.0.1:4173"];
  v
  };

allowFor:{[req]
  o:originOf req;
  k:(`$"Access-Control-Allow-Origin"; `$"Access-Control-Allow-Methods"; `$"Access-Control-Allow-Headers"; `$"Access-Control-Max-Age");
  v:(o; "GET, POST, OPTIONS"; "Content-Type"; "600");
  k!v
  };

wrap:{[req; body] `status`headers`body!(200; allowFor req; body)};

/ Write source to a scratch script and load it: every assignment then lives
/ in the root namespace and survives until the next request.
stageF:{[src]
  f:hsym `$"/tmp/qs-stage-",string .z.p;
  f 0: "\n" vs src;
  system "l ",1_string f;
  `ok`json`text!(1b; ""; "")
  };

valueF:{[src]
  v:value flatten src;
  `ok`json`text!(1b; @[.j.j; v; {""}]; textOf v)
  };

varsNow:{
  ns:system "v";
  `ok`vars!(1b; {[n] `name`type`text!(string n; string type get n; textOf get n)} each ns)
  };

preflight:{[req] `status`headers`body!(204; allowFor req; "")};

httpRoute[`GET; "/health"; {[req] wrap[req; `ok`service`version`port!(1b; "pv"; "qs-bridge-4"; actual)]}];

httpRoute[`GET; "/vars"; {[req] wrap[req; varsNow[]]}];

httpRoute[`POST; "/eval"; {[req] wrap[req; @[{stageF x}; req[`json; `src]; {[e] `ok`error!(0b; "eval: ",errText e)}]]}];

httpRoute[`POST; "/value"; {[req] wrap[req; @[{valueF x}; req[`json; `src]; {[e] `ok`error!(0b; "eval: ",errText e)}]]}];

httpRoute[`OPTIONS; "/eval"; {[req] preflight req}];
httpRoute[`OPTIONS; "/value"; {[req] preflight req}];
httpRoute[`OPTIONS; "/vars"; {[req] preflight req}];
httpRoute[`OPTIONS; "/health"; {[req] preflight req}];

-1 "qs bridge listening on http://127.0.0.1:", string actual;

while[1b; httpPoll 50]
