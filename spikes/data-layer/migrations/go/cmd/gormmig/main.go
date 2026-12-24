// GORM 1.31.2 AutoMigrate + Migrator API on SQLite (mattn driver). Usage: gormmig <step> [explicit]
// step: 1 init | 2 depth | 3 rename | 4 sentat | 5 dropcol | 8 parent default
// "explicit" uses Migrator().RenameColumn / DropColumn instead of relying on AutoMigrate.
package main

import (
	"fmt"
	"os"
	"time"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type User struct {
	ID        string    `gorm:"primaryKey"`
	Email     string    `gorm:"not null;uniqueIndex:users_email_unique"`
	CreatedAt time.Time `gorm:"column:created_at;not null"`
}

// Quake v1 / v2 (adds DepthKm)
type Quake struct {
	ID    string    `gorm:"primaryKey"`
	Mag   float64   `gorm:"not null;index:quakes_mag_index"`
	Place string    `gorm:"not null"`
	Time  time.Time `gorm:"not null;index:quakes_time_index"`
	Lat   float64   `gorm:"not null"`
	Lon   float64   `gorm:"not null"`
}
type QuakeV2 struct {
	Quake
	DepthKm *float64 `gorm:"column:depth_km"`
}

func (QuakeV2) TableName() string { return "quakes" }

type WatchArea struct {
	ID           string  `gorm:"primaryKey"`
	UserID       string  `gorm:"column:user_id;not null;index:watch_areas_user_id"`
	User         User    `gorm:"foreignKey:UserID;references:ID"`
	Name         string  `gorm:"not null"`
	Lat          float64 `gorm:"not null"`
	Lon          float64 `gorm:"not null"`
	RadiusKm     float64 `gorm:"column:radius_km;not null"`
	MinMagnitude float64 `gorm:"column:min_magnitude;not null"`
}

// v3: Name -> Label
type WatchAreaV3 struct {
	ID           string  `gorm:"primaryKey"`
	UserID       string  `gorm:"column:user_id;not null;index:watch_areas_user_id"`
	User         User    `gorm:"foreignKey:UserID;references:ID"`
	Label        string  `gorm:"not null"`
	Lat          float64 `gorm:"not null"`
	Lon          float64 `gorm:"not null"`
	RadiusKm     float64 `gorm:"column:radius_km;not null"`
	MinMagnitude float64 `gorm:"column:min_magnitude;not null"`
}

func (WatchAreaV3) TableName() string { return "watch_areas" }

// v5: MinMagnitude removed
type WatchAreaV5 struct {
	ID       string  `gorm:"primaryKey"`
	UserID   string  `gorm:"column:user_id;not null;index:watch_areas_user_id"`
	User     User    `gorm:"foreignKey:UserID;references:ID"`
	Label    string  `gorm:"not null"`
	Lat      float64 `gorm:"not null"`
	Lon      float64 `gorm:"not null"`
	RadiusKm float64 `gorm:"column:radius_km;not null"`
}

func (WatchAreaV5) TableName() string { return "watch_areas" }

// v8: radius default 50 (parent table of alerts)
type WatchAreaV8 struct {
	ID       string  `gorm:"primaryKey"`
	UserID   string  `gorm:"column:user_id;not null;index:watch_areas_user_id"`
	User     User    `gorm:"foreignKey:UserID;references:ID"`
	Label    string  `gorm:"not null"`
	Lat      float64 `gorm:"not null"`
	Lon      float64 `gorm:"not null"`
	RadiusKm float64 `gorm:"column:radius_km;not null;default:50"`
}

func (WatchAreaV8) TableName() string { return "watch_areas" }

type Alert struct {
	ID      string    `gorm:"primaryKey"`
	AreaID  string    `gorm:"column:area_id;not null;index:alerts_area_id_index"`
	Area    WatchArea `gorm:"foreignKey:AreaID;references:ID"`
	QuakeID string    `gorm:"column:quake_id;not null"`
	SentAt  time.Time `gorm:"column:sent_at;not null"`
}
type AlertV4 struct {
	ID      string      `gorm:"primaryKey"`
	AreaID  string      `gorm:"column:area_id;not null;index:alerts_area_id_index"`
	Area    WatchAreaV3 `gorm:"foreignKey:AreaID;references:ID"`
	QuakeID string    `gorm:"column:quake_id;not null"`
	SentAt  time.Time `gorm:"column:sent_at;not null;default:current_timestamp"`
}

func (AlertV4) TableName() string { return "alerts" }

func main() {
	dsn := "file:mig.sqlite?_foreign_keys=1"
	if os.Getenv("FK") == "0" {
		dsn = "file:mig.sqlite"
	}
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		panic(err)
	}
	step, explicit := os.Args[1], len(os.Args) > 2 && os.Args[2] == "explicit"
	m := db.Migrator()
	var e error
	switch step {
	case "1":
		e = db.AutoMigrate(&User{}, &WatchArea{}, &Quake{}, &Alert{})
	case "2":
		e = db.AutoMigrate(&QuakeV2{})
	case "3":
		if explicit {
			e = m.RenameColumn(&WatchAreaV3{}, "name", "label")
		} else {
			e = db.AutoMigrate(&WatchAreaV3{})
		}
	case "4":
		e = db.AutoMigrate(&AlertV4{})
	case "5":
		if explicit {
			e = m.DropColumn(&WatchAreaV5{}, "min_magnitude")
		} else {
			e = db.AutoMigrate(&WatchAreaV5{})
		}
	case "8":
		e = db.AutoMigrate(&WatchAreaV8{})
	}
	fmt.Printf("step %s explicit=%v err=%v\n", step, explicit, e)
}
