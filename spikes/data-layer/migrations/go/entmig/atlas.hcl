data "external_schema" "ent" {
  program = ["go", "run", "-mod=mod", "ariga.io/atlas-provider-ent", "load", "--path", "./ent/schema", "--dialect", "sqlite"]
}
env "local" {
  src = data.external_schema.ent.url
  dev = "sqlite://dev?mode=memory&_fk=1"
  migration {
    dir = "file://migrations"
  }
}
