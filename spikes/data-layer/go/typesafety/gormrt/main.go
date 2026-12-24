// Shows that GORM's string-based Where("emial = ?") compiles and fails only at runtime.
package main

import (
	"fmt"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

type User struct{ ID, Email string }

func main() {
	db, _ := gorm.Open(sqlite.Open("file::memory:"), &gorm.Config{})
	_ = db.AutoMigrate(&User{})
	var u []User
	fmt.Println("runtime error:", db.Where("emial = ?", "x").Find(&u).Error)
}
