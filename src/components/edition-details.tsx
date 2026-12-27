import { jamRules, type Edition } from "../modules/events/editions";

const points = [["Grafik", 25], ["Oyun tasarımı", 25], ["Tema", 20], ["Teknoloji", 20], ["Ses ve müzik", 10]] as const;

export function EditionDetails({ edition }: { edition: Edition }) {
  return <div className="edition-details">
    <div className="edition-columns">
      <section>
        <h2>Etkinlik takvimi</h2>
        <ol className="edition-schedule">{edition.schedule.map(([date, text]) =>
          <li key={date}><strong>{date}</strong><p>{text}</p></li>)}</ol>
      </section>
      {edition.podium ? <section>
        <h2>Dereceye giren takımlar</h2>
        <ol className="edition-podium">{edition.podium.map((name, i) =>
          <li key={name}><span>0{i+1}</span>{name}</li>)}</ol>
      </section> : <section>
        <h2>Kurallar</h2>
        <ul className="edition-rules">{jamRules.map(rule => <li key={rule}>{rule}</li>)}</ul>
      </section>}
    </div>
    {edition.games && <section><h2>Maraton oyunları</h2>
      <div className="edition-links">{edition.games.map(([name, url]) =>
        <a key={url} href={url} target="_blank" rel="noopener noreferrer">{name} ↗</a>)}</div>
    </section>}
    {edition.year === 2026 && <>
      <section className="edition-score">
        <p className="kicker">Yarışma teması · Zaman</p>
        <h2>Jüri ölçütleri</h2>
        <p>Oyun jürisi için duyurulan 100 puanlık dağılım. Kampa başvuran öğrencilerin seçiminde kullanılmaz.</p>
        <ul>{points.map(([label, value]) => <li key={label}><strong>{value}</strong>{label}</li>)}</ul>
      </section>
      <section>
        <h2>Sık sorulan sorular</h2>
        <details><summary>Kamp için hâlâ başvurabilir miyim?</summary><p>2026 başvuruları 29 Kasım’da sona erdi.</p></details>
        <details><summary>Takımımı önceden kurmam gerekiyor muydu?</summary><p>Takımlar kamp katılımcıları arasından oluşturuldu. Ekip kurma oturumu 13 Aralık programındaydı.</p></details>
        <details><summary>Eğitim programında kimler vardı?</summary><p>Programda Unity için MECHASIM ekibi, Elbruz Nart Şuruh ve Emircan Dede, Blender için Zeynep Yavuz yer aldı. Sanat oturumunu Serdar Yılmaz, yapay zekâ oturumunu Hüseyin Güneş, yayıncılık oturumunu Birkan Beyaz üstlendi.</p></details>
        <details><summary>Yarışma sonuçları açıklandı mı?</summary><p>26 Aralık 2026 itibarıyla <a href="https://itch.io/jam/bauntekoyunmaratonu3/results">maratonun sonuç sayfasında</a> sıralama bulunmuyor. Oyunlar yukarıda alfabetik sırayla listeleniyor.</p></details>
      </section>
    </>}
    <section><h2>Duyurular ve kaynaklar</h2>
      <div className="edition-links">{edition.sources.map(([label, href]) =>
        <a key={href} href={href} target="_blank" rel="noopener noreferrer">{label} ↗</a>)}</div>
    </section>
  </div>;
}
