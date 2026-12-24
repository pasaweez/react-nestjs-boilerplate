package main

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"sort"
	"strings"
	"time"

	"golang.org/x/crypto/argon2"
	"golang.org/x/crypto/bcrypt"
)

func med(a []float64) float64 { s := append([]float64{}, a...); sort.Float64s(s); return (s[9] + s[10]) / 2 }

// PHC encoder (x/crypto/argon2 has none)
func phc(m, t uint32, p uint8, salt, h []byte) string {
	return fmt.Sprintf("$argon2id$v=19$m=%d,t=%d,p=%d$%s$%s", m, t, p, base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(h))
}

func main() {
	pw := []byte("correct horse battery staple")
	type cfg struct {
		name string
		fn   func() string
	}
	a2 := func(m, t uint32) func() string {
		return func() string {
			salt := make([]byte, 16)
			rand.Read(salt)
			return phc(m, t, 1, salt, argon2.IDKey(pw, salt, t, m, 1, 32))
		}
	}
	bc := func(c int) func() string {
		return func() string { h, _ := bcrypt.GenerateFromPassword(pw, c); return string(h) }
	}
	cfgs := []cfg{{"argon2id m=19456,t=2,p=1 (x/crypto)", a2(19456, 2)}, {"argon2id m=47104,t=1,p=1 (x/crypto)", a2(47104, 1)}, {"bcrypt cost=10 (x/crypto)", bc(10)}, {"bcrypt cost=12 (x/crypto)", bc(12)}}
	out := map[string]any{}
	lo, _ := exec.Command("sysctl", "-n", "vm.loadavg").Output()
	_ = lo
	var runs []map[string]any
	for run := 1; run <= 5; run++ {
		l, _ := exec.Command("sysctl", "-n", "vm.loadavg").Output()
		r := map[string]any{"run": run, "loadavg_before": strings.TrimSpace(string(l))}
		ms := map[string]any{}
		for _, c := range cfgs {
			for i := 0; i < 3; i++ {
				c.fn()
			}
			var ts []float64
			var last string
			for i := 0; i < 20; i++ {
				s := time.Now()
				last = c.fn()
				ts = append(ts, float64(time.Since(s).Microseconds())/1000)
			}
			sort.Float64s(ts)
			ms[c.name] = map[string]any{"median": float64(int(med(ts)*10)) / 10, "min": float64(int(ts[0]*10)) / 10, "max": float64(int(ts[19]*10)) / 10, "sample": last[:min(60, len(last))]}
		}
		r["ms"] = ms
		runs = append(runs, r)
	}
	out["runs"] = runs
	_, err := bcrypt.GenerateFromPassword([]byte(strings.Repeat("a", 73)), 10)
	out["bcrypt_73_bytes_error"] = fmt.Sprint(err)
	b, _ := json.MarshalIndent(out, "", "  ")
	os.WriteFile("../hash-go.json", b, 0o644)
	fmt.Println(string(b))
}
