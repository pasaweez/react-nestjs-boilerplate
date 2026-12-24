package env

import (
	"context"
	"dlgo/internal/sqlitedrv"
	"fmt"
	"os"
	"path/filepath"
	"runtime"

	"github.com/jackc/pgx/v5"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

const PGAdmin = "postgres://dl:dl@localhost:55432/postgres"

func DBName(c string) string   { return "dl_go_" + c }
func PGURL(c string) string    { return fmt.Sprintf("postgres://dl:dl@localhost:55432/%s", DBName(c)) }
func MongoURL(c string) string { return "mongodb://localhost:27017/" + DBName(c) + "?replicaSet=rs0" }

func DataDir() string {
	_, f, _, _ := runtime.Caller(0)
	d := filepath.Join(filepath.Dir(f), "../../../data")
	_ = os.MkdirAll(d, 0o755)
	return d
}
func SQLitePath(c string) string { return filepath.Join(DataDir(), "go_"+c+".db") }

// SQLiteDSN: WAL, synchronous NORMAL, foreign keys on, busy timeout 5s.
func SQLiteDSN(c string) string { return sqlitedrv.DSN(SQLitePath(c)) }

func RecreatePG(ctx context.Context, c string) error {
	conn, err := pgx.Connect(ctx, PGAdmin)
	if err != nil {
		return err
	}
	defer conn.Close(ctx)
	if _, err = conn.Exec(ctx, "DROP DATABASE IF EXISTS "+DBName(c)+" WITH (FORCE)"); err != nil {
		return err
	}
	_, err = conn.Exec(ctx, "CREATE DATABASE "+DBName(c))
	return err
}

func RemoveSQLite(c string) {
	for _, s := range []string{"", "-wal", "-shm"} {
		_ = os.Remove(SQLitePath(c) + s)
	}
}

func DropMongo(ctx context.Context, c string) error {
	cl, err := mongo.Connect(options.Client().ApplyURI("mongodb://localhost:27017/?replicaSet=rs0"))
	if err != nil {
		return err
	}
	defer cl.Disconnect(ctx)
	return cl.Database(DBName(c)).Drop(ctx)
}
