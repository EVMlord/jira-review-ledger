export function conditionalRecords({kvs, Filter, FilterConditions}, entityName) {
  const unusedSlot = () => ({entityName, conditions:new Filter().and('marker',FilterConditions.notExists())});
  return {
    async get(key) { return (await kvs.entity(entityName).get(key))?.record; },
    async set(key, record) {
      await kvs.transact().set(key,{marker:1,record},unusedSlot()).execute();
    },
    async appendUnlessPresent(guardKey, key, record) {
      await kvs.transact().check(guardKey,unusedSlot()).set(key,{marker:1,record},unusedSlot()).execute();
    },
    async appendPair(firstKey, firstRecord, secondKey, secondRecord) {
      await kvs.transact().set(firstKey,{marker:1,record:firstRecord},unusedSlot())
        .set(secondKey,{marker:1,record:secondRecord},unusedSlot()).execute();
    }
  };
}
