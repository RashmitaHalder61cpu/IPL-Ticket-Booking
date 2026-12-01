import { useState, useEffect } from "react";
import { supabase } from "./supabase";
import "./App.css";

function App() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [tickets, setTickets] = useState(1);
  const [selectedMatch, setSelectedMatch] = useState("");

  const [message, setMessage] = useState("");

  // FETCH MATCHES FROM SUPABASE
  async function fetchMatches() {
    setLoading(true);

    const { data, error } = await supabase
      .from("matches")
      .select("*")
      .order("id");

    if (error) {
      console.error("Supabase error:", error.message);
      setMatches([]);
      setMessage("Unable to fetch matches: " + error.message);
    } else {
      setMatches(data || []);
      setMessage("");
    }

    setLoading(false);
  }

  // LOAD MATCHES WHEN PAGE OPENS
  useEffect(() => {
    fetchMatches();
  }, []);

  // REALTIME SUBSCRIPTION
  useEffect(() => {
    const channel = supabase
      .channel("matches-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "matches",
        },
        () => {
          fetchMatches();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // BOOK TICKET
  async function bookTicket() {
    setMessage("");

    if (!name.trim() || !email.trim()) {
      setMessage("Please enter your name and email.");
      return;
    }

    if (!selectedMatch) {
      setMessage("Please select a match.");
      return;
    }

    const ticketCount = Number(tickets);

    if (!Number.isInteger(ticketCount) || ticketCount < 1) {
      setMessage("Please enter a valid ticket quantity.");
      return;
    }

    const match = matches.find(
      (item) => String(item.id) === String(selectedMatch)
    );

    if (!match) {
      setMessage("Selected match not found.");
      return;
    }

    if (ticketCount > match.available_seats) {
      setMessage("Not enough seats available.");
      return;
    }

    // UPDATE AVAILABLE SEATS
    const { data: updatedMatch, error: updateError } = await supabase
      .from("matches")
      .update({
        available_seats: match.available_seats - ticketCount,
      })
      .eq("id", match.id)
      .gte("available_seats", ticketCount)
      .select()
      .maybeSingle();

    if (updateError) {
      setMessage("Seat update failed: " + updateError.message);
      return;
    }

    if (!updatedMatch) {
      setMessage("Seats are no longer available. Please try again.");
      await fetchMatches();
      return;
    }

    // INSERT BOOKING
    const { error: bookingError } = await supabase
      .from("booking")
      .insert([
        {
          match_id: match.id,
          user_name: name.trim(),
          match_title: `${match.team1} vs ${match.team2}`,
          tickets: ticketCount,
          total_price: match.price * ticketCount,
        },
      ]);

    if (bookingError) {
      // RESTORE SEATS IF BOOKING FAILS
      await supabase
        .from("matches")
        .update({
          available_seats: updatedMatch.available_seats + ticketCount,
        })
        .eq("id", match.id);

      setMessage("Booking failed: " + bookingError.message);
      await fetchMatches();
      return;
    }

    setMessage("Ticket booked successfully!");

    setName("");
    setEmail("");
    setTickets(1);
    setSelectedMatch("");

    await fetchMatches();
  }

  return (
    <div className="app">
      <header>
        <h1>IPL Ticket Booking</h1>
        <p>Book your favourite IPL match tickets</p>
      </header>

      <main>
        {/* AVAILABLE MATCHES */}
        <section>
          <h2>Available Matches</h2>

          {loading ? (
            <p>Loading matches...</p>
          ) : matches.length === 0 ? (
            <p>No matches available.</p>
          ) : (
            <div className="match-container">
              {matches.map((match) => (
                <div className="match-card" key={match.id}>
                  <h3>
                    {match.team1} vs {match.team2}
                  </h3>

                  <p>Venue: {match.venue}</p>
                  <p>Date: {match.date}</p>
                  <p>Ticket Price: ₹{match.price}</p>
                  <p>Available Seats: {match.available_seats}</p>

                  <button
                    onClick={() => setSelectedMatch(String(match.id))}
                  >
                    Select Match
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* BOOKING FORM */}
        <section className="booking-section">
          <h2>Book Your Tickets</h2>

          <input
            type="text"
            placeholder="Enter your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <input
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <select
            value={selectedMatch}
            onChange={(e) => setSelectedMatch(e.target.value)}
          >
            <option value="">Select Match</option>

            {matches.map((match) => (
              <option key={match.id} value={match.id}>
                {match.team1} vs {match.team2}
              </option>
            ))}
          </select>

          <input
            type="number"
            min="1"
            max="10"
            value={tickets}
            onChange={(e) => setTickets(e.target.value)}
            placeholder="Number of tickets"
          />

          <button onClick={bookTicket}>Book Ticket</button>

          {message && <p className="message">{message}</p>}
        </section>
      </main>
    </div>
  );
}

export default App;