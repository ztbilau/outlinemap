# Vaktérkép

Földrajzi játék böngészőben: országok, városok és USA államok megkeresése vaktérképen.
Több játékos, helyben tárolt eredmények és statisztika. Nincs szerver, nincs telepítendő függőség.

## Feltöltés GitHubra és közzététel
1. Hozz létre egy új repót, és töltsd fel a mappa **tartalmát** a gyökerébe.
2. A repóban: Settings → Pages → Source: *Deploy from a branch*, ág: `main`, mappa: `/ (root)`.
3. Pár perc múlva a játék itt érhető el: `https://<felhasználónév>.github.io/<repó>/`

## Telefonon
Nyisd meg a fenti címet, majd: Android Chrome → ⋮ → *Hozzáadás a kezdőképernyőhöz*;
iPhone Safari → Megosztás → *Főképernyőhöz adás*. Az első betöltés után internet nélkül is működik.
Az `index.html` gépen dupla kattintással is elindul.

## Adatok
Az eredmények a böngésző helyi adatbázisában (IndexedDB) vannak, eszközönként külön.
A böngészőadatok törlése ezeket is törli, ezért a Statisztika oldalon van exportálás.

Frissítéskor az új verzió a következő megnyitáskor jelenik meg.

## Források
Térkép: Natural Earth (world-atlas), US Census Bureau (us-atlas). Városadatok: GeoNames, CC BY 4.0.
