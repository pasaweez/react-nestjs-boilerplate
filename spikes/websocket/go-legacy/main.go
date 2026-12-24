// googollee/go-socket.io v1.7.0 (archived). One connect attempt with socket.io-client v4.
package main

import (
	"log"
	"net/http"
	"os"

	socketio "github.com/googollee/go-socket.io"
)

func main() {
	server := socketio.NewServer(nil)
	server.OnConnect("/", func(s socketio.Conn) error { log.Println("connected:", s.ID()); return nil })
	server.OnEvent("/", "subscribe", func(s socketio.Conn, m map[string]any) string { s.Join("area:1"); return "ok" })
	go server.Serve()
	defer server.Close()
	http.Handle("/socket.io/", server)
	log.Fatal(http.ListenAndServe("127.0.0.1:"+os.Getenv("PORT"), nil))
}
