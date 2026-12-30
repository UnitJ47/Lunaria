package main

import (
 "context"
 "io"
 "net/http"
 "time"
)

func visionAPI(w http.ResponseWriter,r *http.Request) {
 if r.Method!="POST" || r.Header.Get("X-Nexo-Local")!="1" {http.Error(w,"Requisição inválida",403);return}
 if r.ContentLength>24<<20 || r.ContentLength<=0 {http.Error(w,"Tamanho inválido",400);return}
 ctx,cancel:=context.WithTimeout(r.Context(),90*time.Second);defer cancel()
 req,err:=http.NewRequestWithContext(ctx,"POST","http://127.0.0.1:17883/detect",http.MaxBytesReader(w,r.Body,24<<20))
 if err!=nil {http.Error(w,"Falha no motor",500);return}
 req.ContentLength=r.ContentLength
 req.Header.Set("X-Mosaico-Vision","local")
 req.Header.Set("Content-Type","image/png")
 c:=&http.Client{Transport:&http.Transport{Proxy:nil},CheckRedirect:func(_ *http.Request,_ []*http.Request)error{return http.ErrUseLastResponse}}
 res,err:=c.Do(req)
 if err!=nil {reply(w,503,map[string]string{"error":"Modelo neural local indisponível; usando detector de contornos."});return}
 defer res.Body.Close()
 w.Header().Set("Content-Type","application/json");w.WriteHeader(res.StatusCode);io.Copy(w,io.LimitReader(res.Body,1<<20))
}
