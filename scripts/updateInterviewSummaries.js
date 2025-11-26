// MongoDB script to update interview summaries
db = db.getSiblingDB('interview_db');

// Get all summaries
const summaries = db.summaries.find().toArray();
print(`Found ${summaries.length} summaries`);

let updateCount = 0;

// Update each interview with its summary reference
summaries.forEach(function(summary) {
  const result = db.interviews.updateOne(
    { _id: summary.interviewId },
    { $set: { summary: summary._id } }
  );
  
  if (result.modifiedCount > 0) {
    updateCount++;
    print(`Updated interview ${summary.interviewId} with summary ${summary._id}`);
  }
});

print(`Updated ${updateCount} interviews with summary references`);

// Verify the updates
const interviewsWithSummaries = db.interviews.countDocuments({ summary: { $exists: true, $ne: null } });
print(`Total interviews with summaries: ${interviewsWithSummaries}`);