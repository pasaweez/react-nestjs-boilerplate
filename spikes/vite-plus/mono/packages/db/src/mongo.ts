import { MongoClient, type Collection, type Db } from 'mongodb';
import type { Area, AreaInput, Quake } from '@rnb/contracts';
import type { Repo } from './index.js';

export class MongoRepo implements Repo {
  private quakes: Collection<Quake>;
  private areas: Collection<Area>;
  private constructor(
    private client: MongoClient,
    db: Db,
  ) {
    this.quakes = db.collection<Quake>('quakes');
    this.areas = db.collection<Area>('areas');
  }
  static async connect(url: string, dbName: string): Promise<MongoRepo> {
    const client = await new MongoClient(url, {
      directConnection: true,
    }).connect();
    return new MongoRepo(client, client.db(dbName));
  }
  async listQuakes(minMag: number): Promise<Quake[]> {
    return this.quakes
      .find({ mag: { $gte: minMag } }, { projection: { _id: 0 } })
      .sort({ time: -1 })
      .limit(50)
      .toArray();
  }
  async insertQuake(q: Quake): Promise<void> {
    await this.quakes.insertOne({ ...q });
  }
  async listAreas(): Promise<Area[]> {
    return this.areas
      .find({}, { projection: { _id: 0 } })
      .sort({ seq: 1 } as never)
      .toArray();
  }
  async addArea(a: AreaInput): Promise<Area> {
    const id = String((await this.areas.countDocuments()) + 1);
    const doc: Area = { id, ...a };
    await this.areas.insertOne({ ...doc });
    return doc;
  }
  async close(): Promise<void> {
    await this.client.close();
  }
}
