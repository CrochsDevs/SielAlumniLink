import { useParams } from "react-router-dom";
import UserProfile from "../../components/profile/UserProfile";

export default function AlumniProfile() {
  const { id } = useParams();
  return <UserProfile key={id || "own"} profileRole="alumni" />;
}
