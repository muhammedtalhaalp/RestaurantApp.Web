"""SENUS veri setini kayıt oturumuna göre yeniden böler (70/15/15).

Roboflow bölmesi rastgeledir: aynı kayıttan art arda alınmış, neredeyse aynı kareler hem eğitimde hem
testte olur ve başarı olduğundan yüksek çıkar. Burada bir oturumun bütün kareleri tek bir bölmeye gider:
  photo_<n>_<tarih>_<saat>-<dk>-<sn>  -> oturum = tarih + saat
  videos_<kare no>                    -> oturum = art arda 100 karelik blok (aynı videonun yakın kareleri)
  diğerleri                           -> dosya adı (tek kare)

Kullanım:  python egitim/senus_hazirla.py            (veri/senus -> veri/senus-oturum, dosyalar kopyalanmaz, sabit bağlantı)
Görüntülere bakılmaz; yalnız dosya adları ve etiket dosyaları okunur.
"""
import collections, os, random, re, shutil, sys

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KAYNAK = os.path.join(KOK, "veri", "senus")
HEDEF = os.path.join(KOK, "veri", "senus-oturum")
ORAN = {"train": 0.70, "valid": 0.15, "test": 0.15}
SINIFLAR = ["Customer", "Staff", "dirty_table_no_people", "dirty_table_with_people"]


def oturum(ad):
    asil = ad.split(".rf.")[0]
    m = re.match(r"photo_\d+_(\d{4}-\d{2}-\d{2})_(\d{2})-", asil)
    if m:
        return "foto_" + m.group(1) + "_" + m.group(2)
    m = re.match(r"videos_(\d+)", asil)
    if m:
        return "video_%03d" % (int(m.group(1)) // 100)
    return "tek_" + asil


def main():
    kareler = []  # (oturum, görüntü yolu, etiket yolu)
    for bol in ("train", "valid", "test"):
        for ad in sorted(os.listdir(os.path.join(KAYNAK, bol, "images"))):
            etiket = os.path.join(KAYNAK, bol, "labels", os.path.splitext(ad)[0] + ".txt")
            kareler.append((oturum(ad), os.path.join(KAYNAK, bol, "images", ad), etiket))

    gruplar = collections.defaultdict(list)
    for k in kareler:
        gruplar[k[0]].append(k)

    # Her oturumun sınıf kutu sayıları; bölme, kare sayısı ve her sınıfın kutu sayısı hedef orana en yakın
    # olacak şekilde seçilir (sabit tohumla 5000 rastgele açgözlü deneme, en iyisi).
    def say(ks):
        c = collections.Counter()
        for _, _, lbl in ks:
            for satir in open(lbl, encoding="utf-8"):
                if satir.strip():
                    c[int(satir.split()[0])] += 1
        return c
    sinif = {g: say(ks) for g, ks in gruplar.items()}
    toplam = len(kareler)
    hedef = {"kare": toplam, **{i: sum(sinif[g][i] for g in gruplar) for i in range(len(SINIFLAR))}}

    def puan(at):
        p = 0.0
        for b in ORAN:
            gs = [g for g in at if at[g] == b]
            olc = {"kare": sum(len(gruplar[g]) for g in gs), **{i: sum(sinif[g][i] for g in gs) for i in range(len(SINIFLAR))}}
            for k, h in hedef.items():
                p += ((olc[k] - ORAN[b] * h) / max(1, ORAN[b] * h)) ** 2
        return p

    rnd = random.Random(42)
    en_iyi, en_iyi_puan = None, float("inf")
    for _ in range(5000):
        adlar = list(gruplar)
        rnd.shuffle(adlar)
        at = {}
        for g in adlar:
            secenek = []
            for b in ORAN:
                at[g] = b
                secenek.append((puan(at), rnd.random(), b))
            at[g] = min(secenek)[2]
        pp = puan(at)
        if pp < en_iyi_puan:
            en_iyi, en_iyi_puan = dict(at), pp
    atama = en_iyi
    sayi = {b: sum(len(gruplar[g]) for g in atama if atama[g] == b) for b in ORAN}

    if os.path.isdir(HEDEF):
        shutil.rmtree(HEDEF)
    kutu = {b: collections.Counter() for b in ORAN}
    for g, ks in gruplar.items():
        b = atama[g]
        for d in ("images", "labels"):
            os.makedirs(os.path.join(HEDEF, b, d), exist_ok=True)
        for _, img, lbl in ks:
            for kaynak, d in ((img, "images"), (lbl, "labels")):
                hedef = os.path.join(HEDEF, b, d, os.path.basename(kaynak))
                try:
                    os.link(kaynak, hedef)
                except OSError:
                    shutil.copy2(kaynak, hedef)
            for satir in open(lbl, encoding="utf-8"):
                if satir.strip():
                    kutu[b][SINIFLAR[int(satir.split()[0])]] += 1

    with open(os.path.join(HEDEF, "data.yaml"), "w", encoding="utf-8") as f:
        f.write("path: %s\ntrain: train/images\nval: valid/images\ntest: test/images\nnc: %d\nnames: %s\n"
                % (HEDEF.replace("\\", "/"), len(SINIFLAR), SINIFLAR))
    with open(os.path.join(HEDEF, "bolme.csv"), "w", encoding="utf-8") as f:
        f.write("oturum,bolme,kare\n")
        for g in sorted(gruplar):
            f.write("%s,%s,%d\n" % (g, atama[g], len(gruplar[g])))

    print("oturum sayısı:", len(gruplar))
    for b in ORAN:
        n_otr = sum(1 for g in atama if atama[g] == b)
        print("%-5s %4d kare (%%%2.0f), %3d oturum, kutular: %s" % (b, sayi[b], 100 * sayi[b] / toplam, n_otr, dict(kutu[b])))


if __name__ == "__main__":
    sys.exit(main())
